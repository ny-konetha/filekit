from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.pdf_ocr import PdfError, analyze_pdf, ocr_pdf
from app.pdf_word import read_pdf_pages
from app.table_excel import XLSX_TYPE, Sheets, build_workbook
from app.word_docx import DOCX_TYPE, build_docx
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


@router.post(
    "/to-excel",
    response_class=Response,
    responses={200: {"content": {XLSX_TYPE: {}}, "description": "The Excel workbook"}},
)
async def to_excel(
    file: Annotated[UploadFile, File()],
    sheets: Annotated[Sheets, Form()] = Sheets.PER_PAGE,
):
  """Rebuild the tables (and other text) of every page as an Excel workbook:
  one sheet per page, or all pages on one sheet with the headings each page
  repeats kept once.

  Works on scanned PDFs: pages are read with OCR.
  """
  data = await read_upload(file, PDF_TYPES, "a PDF file")
  try:
    pages = await run_in_threadpool(analyze_pdf, data)
  except PdfError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  except Exception as exc:
    raise HTTPException(status_code=400, detail=f"Could not process PDF: {exc}") from exc

  if not any(page.lines for _, page in pages):
    raise HTTPException(status_code=400, detail="No text was found in the PDF")
  workbook = await run_in_threadpool(build_workbook, pages, sheets)
  return Response(
      content=workbook,
      media_type=XLSX_TYPE,
      headers={"Content-Disposition": 'attachment; filename="tables.xlsx"'},
  )


@router.post(
    "/to-word",
    response_class=Response,
    responses={200: {"content": {DOCX_TYPE: {}}, "description": "The Word document"}},
)
async def to_word(file: Annotated[UploadFile, File()]):
  """Convert a PDF to an editable Word document: paragraphs, headings, tables,
  fonts and colours. Pages with real text are read directly; scanned pages
  are read with OCR.
  """
  data = await read_upload(file, PDF_TYPES, "a PDF file")
  try:
    pages = await run_in_threadpool(read_pdf_pages, data)
  except PdfError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  except Exception as exc:
    raise HTTPException(status_code=400, detail="Could not process this PDF") from exc

  if not any(page.layout.lines for page in pages):
    raise HTTPException(status_code=400, detail="No text was found in the PDF")
  document = await run_in_threadpool(build_docx, pages)
  return Response(
      content=document,
      media_type=DOCX_TYPE,
      headers={"Content-Disposition": 'attachment; filename="document.docx"'},
  )
