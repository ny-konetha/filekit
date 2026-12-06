import io
from typing import Annotated

import pdfplumber
from fastapi import APIRouter, File, UploadFile

from filekit_common import read_upload

router = APIRouter(prefix="/pdf", tags=["pdf"])

PDF_TYPES = {"application/pdf", "application/octet-stream"}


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
