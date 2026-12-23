from pathlib import PurePath
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.language import Language
from app.pdf_ocr import MAX_PAGES, Deadline, PdfError, analyze_pdf, count_pages, ocr_pdf
from app.pdf_word import read_pdf_pages
from app.table_excel import XLSX_TYPE, Sheets, build_workbook
from app.word_docx import DOCX_TYPE, build_docx
from filekit_common import read_upload

router = APIRouter(prefix="/pdf", tags=["pdf"])

PDF_TYPES = {"application/pdf", "application/octet-stream"}
MAX_EXCEL_PDFS = 10  # PDFs in one workbook; their pages together count against MAX_PAGES


@router.post("/extract-text")
async def extract_text(
    file: Annotated[UploadFile, File()],
    language: Annotated[Language, Form()] = Language.AUTO,
):
  """OCR every page of a PDF. Works on scanned PDFs that have no selectable text,
  and on Khmer, which PDFs rarely store right. `language`: `en-zh` (English,
  Chinese), `km` (Khmer, English) or `auto` (found out for each page).
  """
  data = await read_upload(file, PDF_TYPES, "a PDF file")

  try:
    pages = await run_in_threadpool(ocr_pdf, data, language)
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
    file: Annotated[UploadFile | None, File(description="A PDF")] = None,
    files: Annotated[list[UploadFile] | None, File(description="PDFs, in order: all go in one workbook")] = None,
    sheets: Annotated[Sheets, Form()] = Sheets.PER_PAGE,
    language: Annotated[Language, Form()] = Language.AUTO,
):
  """Rebuild the tables (and other text) of every page as an Excel workbook:
  one sheet per page, or all pages on one sheet with the headings each page
  repeats kept once. Several PDFs (`files`, e.g. a statement for each month)
  go in one workbook, in the order sent; their sheets are named after them.

  Works on scanned PDFs: pages are read with OCR, in `language`: `en-zh`
  (English, Chinese), `km` (Khmer, English) or `auto` (found out for each page).
  """
  uploads = ([file] if file else []) + (files or [])
  if not uploads:
    raise HTTPException(status_code=400, detail="Expected PDF files")
  if len(uploads) > MAX_EXCEL_PDFS:
    raise HTTPException(status_code=400, detail=f"Too many files; the maximum is {MAX_EXCEL_PDFS}")
  pdfs = [(upload.filename or "document.pdf", await read_upload(upload, PDF_TYPES, "a PDF file")) for upload in uploads]
  several = len(pdfs) > 1

  def failed(name: str, message: str) -> HTTPException:
    return HTTPException(status_code=400, detail=f"{name}: {message}" if several else message)

  if several:
    counts = []
    for name, data in pdfs:
      try:
        counts.append(await run_in_threadpool(count_pages, data))
      except PdfError as exc:
        raise failed(name, str(exc)) from exc
    if sum(counts) > MAX_PAGES:
      raise HTTPException(
          status_code=400, detail=f"These PDFs have {sum(counts)} pages in total; the maximum is {MAX_PAGES}"
      )

  pages = []
  deadline = Deadline()
  for name, data in pdfs:
    try:
      read = await run_in_threadpool(analyze_pdf, data, language, deadline)
    except PdfError as exc:
      raise failed(name, str(exc)) from exc
    except Exception as exc:
      raise failed(name, f"Could not process PDF: {exc}") from exc
    # Sheet names have at most 31 characters: keep room for " p10"
    stem = PurePath(name).stem[:27].strip()
    pages += [(f"{stem} p{number}" if several else page_name, page) for number, (page_name, page) in enumerate(read, 1)]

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
