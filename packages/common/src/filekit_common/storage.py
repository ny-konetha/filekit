"""Large files through S3, past Lambda's 6 MB request and response limits.

Uploads: the browser asks POST /uploads for presigned S3 forms, uploads the files
straight to S3, then calls the tool as usual, but with each file part replaced by
a small placeholder (content type UPLOAD_TYPE, body {"key": ..., "type": ...}).
read_upload() swaps the placeholder for the file from S3, and deletes it there.

Results: ResultLinkMiddleware puts any response too big for Lambda in S3, and
returns {"url", "filename", "size"} (content type RESULT_TYPE) instead; the
browser downloads the file from the short-lived link.

Both need UPLOAD_BUCKET. Without it, running locally, the portal sends files of any
size directly, and results come back the same way. The bucket's lifecycle rule removes anything left
behind after a day.
"""

import json
import logging
import os
import re
import uuid
from functools import cache
from urllib.parse import quote, unquote

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)

MB = 1024 * 1024
UPLOAD_TYPE = "application/x-filekit-upload"
RESULT_TYPE = "application/vnd.filekit.result+json"

BUCKET = os.getenv("UPLOAD_BUCKET", "")
# Lambda Function URLs take and return at most 6 MB, and binary bodies grow by a
# third when base64-encoded: keep direct requests and responses under 4 MB
DIRECT_LIMIT = 4 * MB
# Total size of the files sent to one tool call
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "50")) * MB if BUCKET else DIRECT_LIMIT
MAX_RESULT_BYTES = 100 * MB if BUCKET else DIRECT_LIMIT
MAX_UPLOAD_FILES = 20
LINK_SECONDS = 15 * 60
_KEY = re.compile(r"uploads/[0-9a-f]{32}")


@cache
def _s3():
  import boto3
  from botocore.config import Config

  # Regional, virtual-hosted URLs: the global endpoint redirects new buckets
  # outside us-east-1, which breaks presigned POSTs from the browser. A local
  # S3 stand-in (AWS_ENDPOINT_URL_S3, e.g. moto or MinIO) needs path-style URLs.
  style = "path" if os.getenv("AWS_ENDPOINT_URL_S3") else "virtual"
  return boto3.client(
      "s3",
      region_name=os.getenv("AWS_REGION"),
      config=Config(signature_version="s3v4", s3={"addressing_style": style}),
  )


def _mb(size: int) -> str:
  return f"{size / MB:g} MB"


# ---------- Uploads ----------

class UploadSpec(BaseModel):
  name: str = Field(max_length=255)
  size: int = Field(gt=0)


class UploadRequest(BaseModel):
  files: list[UploadSpec] = Field(min_length=1, max_length=MAX_UPLOAD_FILES)


router = APIRouter()


@router.post("/uploads", summary="Presigned S3 forms for uploading large files")
async def create_uploads(request: UploadRequest):
  if not BUCKET:
    raise HTTPException(status_code=404, detail=f"Files over {_mb(DIRECT_LIMIT)} aren't supported here")
  total = sum(spec.size for spec in request.files)
  if total > MAX_UPLOAD_BYTES:
    raise HTTPException(status_code=413, detail=f"The files are too large; the limit is {_mb(MAX_UPLOAD_BYTES)}")

  def presign(spec: UploadSpec) -> dict:
    key = f"uploads/{uuid.uuid4().hex}"
    form = _s3().generate_presigned_post(
        BUCKET, key, Conditions=[["content-length-range", 1, spec.size]], ExpiresIn=LINK_SECONDS,
    )
    return {"key": key, "url": form["url"], "fields": form["fields"]}

  return {"uploads": [await run_in_threadpool(presign, spec) for spec in request.files]}


async def read_stored_upload(placeholder: bytes) -> tuple[str, bytes]:
  """The (content type, bytes) of a file uploaded to S3, which is then deleted there."""
  try:
    info = json.loads(placeholder)
    key, content_type = str(info["key"]), str(info["type"])
  except (ValueError, KeyError, TypeError):
    raise HTTPException(status_code=400, detail="Invalid upload reference") from None
  if not BUCKET or not _KEY.fullmatch(key):
    raise HTTPException(status_code=400, detail="Invalid upload reference")

  def fetch() -> bytes:
    s3 = _s3()
    try:
      obj = s3.get_object(Bucket=BUCKET, Key=key)
    except s3.exceptions.NoSuchKey:
      raise HTTPException(status_code=400, detail="The uploaded file has expired. Please upload it again.") from None
    if obj["ContentLength"] > MAX_UPLOAD_BYTES:
      raise HTTPException(status_code=413, detail=f"The file is too large; the limit is {_mb(MAX_UPLOAD_BYTES)}")
    data = obj["Body"].read()
    try:
      s3.delete_object(Bucket=BUCKET, Key=key)
    except Exception:  # the lifecycle rule removes it within a day anyway
      logger.warning("Could not delete %s", key, exc_info=True)
    return data

  return content_type, await run_in_threadpool(fetch)


# ---------- Results ----------

def _filename(headers: list[tuple[bytes, bytes]]) -> str:
  for name, value in headers:
    if name.lower() == b"content-disposition":
      match = re.search(r"filename\*=UTF-8''([^;]+)|filename=\"?([^\";]+)", value.decode("latin-1"))
      if match:
        return unquote(match.group(1)) if match.group(1) else match.group(2)
  return "result"


def _header(headers: list[tuple[bytes, bytes]], name: bytes) -> str:
  return next((v.decode("latin-1") for n, v in headers if n.lower() == name), "")


class ResultLinkMiddleware:
  """Sends responses too big for Lambda through S3, as a download link."""

  def __init__(self, app: ASGIApp, limit: int = DIRECT_LIMIT) -> None:
    self.app = app
    self.limit = limit

  async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
    if scope["type"] != "http" or not BUCKET:
      await self.app(scope, receive, send)
      return

    start: Message | None = None
    chunks: list[bytes] = []

    async def buffer(message: Message) -> None:
      nonlocal start
      if message["type"] == "http.response.start":
        start = message
      elif message["type"] == "http.response.body":
        chunks.append(message.get("body", b""))
        if not message.get("more_body", False):
          await finish()
      else:
        await send(message)

    async def finish() -> None:
      assert start is not None
      body = b"".join(chunks)
      if start["status"] != 200 or len(body) <= self.limit:
        await send(start)
        await send({"type": "http.response.body", "body": body})
        return
      headers = start["headers"]
      filename = _filename(headers)
      content_type = _header(headers, b"content-type") or "application/octet-stream"
      url = await run_in_threadpool(_store_result, body, filename, content_type)
      payload = json.dumps({"url": url, "filename": filename, "size": len(body)}).encode()
      kept = [(n, v) for n, v in headers if n.lower() not in (b"content-type", b"content-length", b"content-disposition")]
      await send({
          "type": "http.response.start",
          "status": 200,
          "headers": [*kept, (b"content-type", RESULT_TYPE.encode()), (b"content-length", str(len(payload)).encode())],
      })
      await send({"type": "http.response.body", "body": payload})

    await self.app(scope, receive, buffer)


def _store_result(body: bytes, filename: str, content_type: str) -> str:
  key = f"results/{uuid.uuid4().hex}/{quote(filename, safe='')}"
  disposition = f"attachment; filename*=UTF-8''{quote(filename, safe='')}"
  s3 = _s3()
  s3.put_object(Bucket=BUCKET, Key=key, Body=body, ContentType=content_type, ContentDisposition=disposition)
  return s3.generate_presigned_url(
      "get_object",
      Params={"Bucket": BUCKET, "Key": key, "ResponseContentDisposition": disposition},
      ExpiresIn=LINK_SECONDS,
  )
