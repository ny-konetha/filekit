from typing import Annotated

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.pdf_ocr import PdfError, ocr_pdf
from filekit_common import read_upload

router = APIRouter(prefix="/pdf", tags=["pdf"])

PDF_TYPES = {"application/pdf", "application/octet-stream"}


@router.post("/extract-text")
async def extract_text(file: Annotated[UploadFile, File()]):
  """OCR every page of a PDF. Works on scanned PDFs that have no selectable text."""
  data = await read_upload(file, PDF_TYPES, "a PDF file")

  try:
    pages = await run_in_threadpool(ocr_pdf, data)
  except PdfError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  except Exception as exc:
    raise HTTPException(status_code=400, detail=f"Could not process PDF: {exc}") from exc

  full_text = "\n\n".join(p["text"] for p in pages if p["text"])
  return {
      "service": "api-ocr",
      "page_count": len(pages),
      "line_count": sum(len(p["lines"]) for p in pages),
      "has_text": bool(full_text.strip()),
      "text": full_text,
      "pages": pages,
  }
