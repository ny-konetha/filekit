import io
from typing import Annotated

import pdfplumber
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.pdf_compress import (
  MAX_TARGET_BYTES,
  MIN_TARGET_BYTES,
  CompressLevel,
  compress_pdf,
  compress_to_size,
)
from app.pdf_security import Restrictions, protect_pdf, unlock_pdf
from app.pdf_tools import (
  MAX_MERGE_FILES,
  PDF_TYPE,
  PdfToolError,
  SplitMode,
  merge_pdfs,
  split_pdf,
)
from filekit_common import read_upload

router = APIRouter(prefix="/pdf", tags=["pdf"])

PDF_TYPES = {"application/pdf", "application/octet-stream"}


def _download(data: bytes, media_type: str, filename: str) -> Response:
  return Response(
      content=data,
      media_type=media_type,
      headers={"Content-Disposition": f'attachment; filename="{filename}"'},
  )


@router.post(
    "/merge",
    response_class=Response,
    responses={200: {"content": {PDF_TYPE: {}}, "description": "The merged PDF"}},
)
async def merge(files: Annotated[list[UploadFile], File(description="PDFs, in order")]):
  """Join several PDFs into one, in the order given."""
  if len(files) > MAX_MERGE_FILES:
    raise HTTPException(status_code=400, detail=f"Too many files; the maximum is {MAX_MERGE_FILES}")
  pdfs = [(file.filename or "file.pdf", await read_upload(file, PDF_TYPES, "PDF files")) for file in files]
  try:
    merged = await run_in_threadpool(merge_pdfs, pdfs)
  except PdfToolError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  return _download(merged, PDF_TYPE, "merged.pdf")


@router.post(
    "/split",
    response_class=Response,
    responses={200: {"content": {"application/zip": {}, PDF_TYPE: {}}, "description": "A ZIP of PDFs, or one PDF"}},
)
async def split(
    file: Annotated[UploadFile, File()],
    mode: Annotated[SplitMode, Form()] = SplitMode.EACH,
    ranges: Annotated[str, Form(description="Pages, e.g. '1-3, 5, 8-' (for ranges and extract)")] = "",
):
  """Split a PDF: every page into its own PDF (each), every range into its own
  PDF (ranges), both returned as a ZIP; or the chosen pages as one PDF (extract)."""
  data = await read_upload(file, PDF_TYPES, "a PDF file")
  name = file.filename or "document.pdf"
  try:
    result = await run_in_threadpool(split_pdf, data, name, mode, ranges)
  except PdfToolError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  extension = "pdf" if result.media_type == PDF_TYPE else "zip"
  return _download(result.data, result.media_type, f"split.{extension}")


@router.post("/extract-text")
async def extract_text(file: Annotated[UploadFile, File()]):
  data = await read_upload(file, PDF_TYPES, "a PDF file")

  pages = []
  with pdfplumber.open(io.BytesIO(data)) as pdf:
    for index, page in enumerate(pdf.pages, start=1):
      pages.append({"page": index, "text": page.extract_text() or ""})

  full_text = "\n\n".join(p["text"] for p in pages if p["text"])
  return {
      "service": "api-convert",
      "page_count": len(pages),
      "has_selectable_text": bool(full_text.strip()),
      "text": full_text,
      "pages": pages,
  }


@router.post(
    "/compress",
    response_class=Response,
    responses={200: {"content": {PDF_TYPE: {}}, "description": "The smaller PDF (or the original, if it can't be made smaller)"}},
)
async def compress(
    file: Annotated[UploadFile, File()],
    level: Annotated[CompressLevel, Form()] = CompressLevel.RECOMMENDED,
    target_kb: Annotated[
        int | None,
        Form(ge=MIN_TARGET_BYTES // 1024, le=MAX_TARGET_BYTES // 1024, description="Largest size wanted, in KB; replaces `level`"),
    ] = None,
):
  """Make a PDF smaller. `lossless` only rewrites the file structure; `recommended`
  (150 DPI) and `strong` (96 DPI) also shrink and re-encode images as JPEG.

  With `target_kb`, images are shrunk only as much as needed to fit. If the PDF
  can't get that small, the smallest version is returned: compare its size."""
  data = await read_upload(file, PDF_TYPES, "a PDF file")
  try:
    if target_kb is None:
      result = await run_in_threadpool(compress_pdf, data, level)
    else:
      result = await run_in_threadpool(compress_to_size, data, target_kb * 1024)
  except PdfToolError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  return _download(result.data, PDF_TYPE, "compressed.pdf")


@router.post(
    "/protect",
    response_class=Response,
    responses={200: {"content": {PDF_TYPE: {}}, "description": "The password-protected PDF"}},
)
async def protect(
    file: Annotated[UploadFile, File()],
    password: Annotated[str, Form(description="Needed to open the PDF")],
    allow_print: Annotated[bool, Form()] = True,
    allow_copy: Annotated[bool, Form()] = True,
    allow_edit: Annotated[bool, Form()] = True,
):
  """Encrypt a PDF (AES-256) with a password, optionally restricting printing,
  copying and editing."""
  data = await read_upload(file, PDF_TYPES, "a PDF file")
  allow = Restrictions(print=allow_print, copy=allow_copy, edit=allow_edit)
  try:
    result = await run_in_threadpool(protect_pdf, data, password, allow)
  except PdfToolError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  return _download(result, PDF_TYPE, "protected.pdf")


@router.post(
    "/unlock",
    response_class=Response,
    responses={200: {"content": {PDF_TYPE: {}}, "description": "The PDF without password or restrictions"}},
)
async def unlock(
    file: Annotated[UploadFile, File()],
    password: Annotated[str, Form(description="The password to open the PDF, if it has one")] = "",
):
  """Remove a PDF's password and restrictions. The password is needed if the
  PDF asks for one when opened."""
  data = await read_upload(file, PDF_TYPES, "a PDF file")
  try:
    result = await run_in_threadpool(unlock_pdf, data, password)
  except PdfToolError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  return _download(result, PDF_TYPE, "unlocked.pdf")
