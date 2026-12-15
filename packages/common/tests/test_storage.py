import json
from typing import Annotated

import boto3
import pytest
import requests
from fastapi import File, Response, UploadFile
from fastapi.testclient import TestClient
from moto import mock_aws

from filekit_common import create_app, read_upload, storage
from filekit_common.storage import DIRECT_LIMIT, RESULT_TYPE, UPLOAD_TYPE

BUCKET = "filekit-test"
PDF = b"%PDF-1.4 test file"


@pytest.fixture
def s3():
  with mock_aws():
    storage._s3.cache_clear()
    client = boto3.client("s3")
    client.create_bucket(Bucket=BUCKET, CreateBucketConfiguration={"LocationConstraint": "ap-southeast-1"})
    yield client
  storage._s3.cache_clear()


@pytest.fixture
def client(s3):
  app = create_app("test", "Test")

  @app.post("/echo")
  async def echo(file: Annotated[UploadFile, File()]):
    data = await read_upload(file, {"application/pdf"}, "a PDF file")
    return Response(data, media_type="application/pdf")

  @app.post("/big")
  async def big():
    return Response(
        b"x" * (DIRECT_LIMIT + 1), media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="big result.pdf"'},
    )

  return TestClient(app)


def presign(client, *sizes):
  response = client.post("/uploads", json={"files": [{"name": f"f{i}.pdf", "size": s} for i, s in enumerate(sizes)]})
  assert response.status_code == 200, response.text
  return response.json()["uploads"]


def placeholder(key, content_type="application/pdf"):
  return {"file": ("big.pdf", json.dumps({"key": key, "type": content_type}), UPLOAD_TYPE)}


def test_presigned_upload_round_trip(client, s3):
  [upload] = presign(client, len(PDF))
  assert upload["key"].startswith("uploads/")
  assert "policy" in upload["fields"]
  # The browser's part: post the file to the presigned form
  sent = requests.post(upload["url"], data=upload["fields"], files={"file": ("blob", PDF)}, timeout=10)
  assert sent.status_code == 204

  response = client.post("/echo", files=placeholder(upload["key"]))
  assert response.status_code == 200
  assert response.content == PDF
  # Deleted from S3 once read
  assert s3.list_objects_v2(Bucket=BUCKET).get("KeyCount", 0) == 0
  again = client.post("/echo", files=placeholder(upload["key"]))
  assert again.status_code == 400
  assert "expired" in again.json()["detail"]


def test_direct_uploads_still_work(client):
  response = client.post("/echo", files={"file": ("a.pdf", PDF, "application/pdf")})
  assert response.status_code == 200
  assert response.content == PDF


@pytest.mark.parametrize("key", ["results/abc/file.pdf", "uploads/../secret", "uploads/xyz", ""])
def test_only_upload_keys_can_be_read(client, s3, key):
  s3.put_object(Bucket=BUCKET, Key="results/abc/file.pdf", Body=PDF)
  response = client.post("/echo", files=placeholder(key))
  assert response.status_code == 400
  assert response.json()["detail"] == "Invalid upload reference"


def test_placeholder_type_is_checked(client, s3):
  [upload] = presign(client, len(PDF))
  s3.put_object(Bucket=BUCKET, Key=upload["key"], Body=PDF)
  response = client.post("/echo", files=placeholder(upload["key"], "image/png"))
  assert response.status_code == 400
  assert response.json()["detail"] == "Expected a PDF file"


def test_broken_placeholder(client):
  response = client.post("/echo", files={"file": ("a.pdf", b"not json", UPLOAD_TYPE)})
  assert response.status_code == 400


def test_upload_limits(client):
  too_big = client.post("/uploads", json={"files": [{"name": "a.pdf", "size": storage.MAX_UPLOAD_BYTES + 1}]})
  assert too_big.status_code == 413
  too_many = client.post("/uploads", json={"files": [{"name": "a.pdf", "size": 1}] * (storage.MAX_UPLOAD_FILES + 1)})
  assert too_many.status_code == 422


def test_large_result_comes_back_as_a_link(client):
  response = client.post("/big")
  assert response.status_code == 200
  assert response.headers["content-type"] == RESULT_TYPE
  link = response.json()
  assert link["filename"] == "big result.pdf"
  assert link["size"] == DIRECT_LIMIT + 1
  download = requests.get(link["url"], timeout=10)
  assert download.status_code == 200
  assert len(download.content) == DIRECT_LIMIT + 1
  assert "big%20result.pdf" in download.headers["content-disposition"]


def test_small_results_and_errors_are_unchanged(client):
  small = client.post("/echo", files={"file": ("a.pdf", PDF, "application/pdf")})
  assert small.headers["content-type"] == "application/pdf"
  error = client.post("/echo", files={"file": ("a.png", PDF, "image/png")})
  assert error.status_code == 400
  assert error.json() == {"detail": "Expected a PDF file"}
