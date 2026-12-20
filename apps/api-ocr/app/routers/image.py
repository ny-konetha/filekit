from enum import StrEnum
from pathlib import PurePath
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image

from app.background import MAX_MEGAPIXELS, ImageTooLarge, NoSubject, subject_mask
from app.layout_pdf import PageLayout, analyze_page, build_layout_pdf, straighten
from app.ocr import crop_to_paper, lines_to_text, load_image, run_ocr, upscale_small
from app.pdf_fonts import PageSize
from app.pdf_word import WordPage
from app.table_excel import XLSX_TYPE, build_workbook
from app.text_pdf import build_text_pdf
from app.word_docx import DOCX_TYPE, build_docx
from filekit_common import read_upload

router = APIRouter(prefix="/image", tags=["image"])

IMAGE_TYPES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/bmp",
    "image/tiff",
    "image/webp",
    "application/octet-stream",
}

# OCR takes roughly 1–3 s per image; API Gateway gives up after 29 s, so keep this low.
MAX_TEXT_PDF_IMAGES = 10


@router.post("/extract-text")
async def extract_text(file: Annotated[UploadFile, File()]):
  data = await read_upload(file, IMAGE_TYPES, "an image file")

  try:
    lines = await run_in_threadpool(run_ocr, data)
  except Exception as exc:
    raise HTTPException(status_code=400, detail=f"Could not process image: {exc}") from exc

  full_text = lines_to_text(lines)
  return {
      "service": "api-ocr",
      "line_count": len(lines),
      "has_text": bool(full_text.strip()),
      "text": full_text,
      "lines": lines,
  }


class Layout(StrEnum):
  ORIGINAL = "original"  # text redrawn where it was: keeps alignment, tables, font sizes, colours
  FLOW = "flow"  # plain text reflowed into headings and paragraphs


def _ocr_page(data: bytes, layout: Layout) -> list[dict] | PageLayout:
  # Decode once, upright and level, so OCR coordinates and colour sampling refer
  # to the same pixels
  image = straighten(crop_to_paper(upscale_small(load_image(data))))
  if layout is Layout.ORIGINAL:
    return analyze_page(image, run_ocr(image, words=True))
  return run_ocr(image)


@router.post(
    "/to-text-pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The PDF file"}},
)
async def to_text_pdf(
    files: Annotated[list[UploadFile], File(description="Images, in page order")],
    page_size: Annotated[PageSize, Form()] = PageSize.A4,
    layout: Annotated[Layout, Form()] = Layout.ORIGINAL,
):
  """OCR one or more images and write their text as a PDF document (text only, no images).

  `original` keeps each line's position, size and colour plus table lines;
  `flow` rebuilds plain headings and paragraphs. One page per image; images with
  no text are skipped.
  """
  if len(files) > MAX_TEXT_PDF_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_TEXT_PDF_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  pages = []
  for name, data in images:
    try:
      pages.append(await run_in_threadpool(_ocr_page, data, layout))
    except Exception as exc:
      raise HTTPException(status_code=400, detail=f"Could not read image '{name}'") from exc

  has_text = any(page.lines if isinstance(page, PageLayout) else page for page in pages)
  if not has_text:
    raise HTTPException(status_code=400, detail="No text was found in the images")

  build = build_layout_pdf if layout is Layout.ORIGINAL else build_text_pdf
  pdf = await run_in_threadpool(build, pages, page_size)
  return Response(
      content=pdf,
      media_type="application/pdf",
      headers={"Content-Disposition": 'attachment; filename="text.pdf"'},
  )


@router.post(
    "/to-excel",
    response_class=Response,
    responses={200: {"content": {XLSX_TYPE: {}}, "description": "The Excel workbook"}},
)
async def to_excel(files: Annotated[list[UploadFile], File(description="Images; one sheet each")]):
  """Rebuild the tables (and other text) in images as an Excel workbook.

  Rows and columns are kept, numbers become real numbers, and bold, text
  colours and cell shading are copied. One sheet per image, named after it.
  """
  if len(files) > MAX_TEXT_PDF_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_TEXT_PDF_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  pages = []
  for name, data in images:
    try:
      pages.append((PurePath(name).stem, await run_in_threadpool(_ocr_page, data, Layout.ORIGINAL)))
    except Exception as exc:
      raise HTTPException(status_code=400, detail=f"Could not read image '{name}'") from exc

  if not any(page.lines for _, page in pages):
    raise HTTPException(status_code=400, detail="No text was found in the images")
  workbook = await run_in_threadpool(build_workbook, pages)
  return Response(
      content=workbook,
      media_type=XLSX_TYPE,
      headers={"Content-Disposition": 'attachment; filename="tables.xlsx"'},
  )


A4_PT = (595.28, 841.89)


@router.post(
    "/to-word",
    response_class=Response,
    responses={200: {"content": {DOCX_TYPE: {}}, "description": "The Word document"}},
)
async def to_word(files: Annotated[list[UploadFile], File(description="Images, in page order")]):
  """Read the text in images with OCR and rebuild it as an editable Word
  document: paragraphs, headings and tables. Each image starts a new page.
  """
  if len(files) > MAX_TEXT_PDF_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_TEXT_PDF_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  pages = []
  for name, data in images:
    try:
      layout = await run_in_threadpool(_ocr_page, data, Layout.ORIGINAL)
    except Exception as exc:
      raise HTTPException(status_code=400, detail=f"Could not read image '{name}'") from exc
    # Images have no page size: fit the image's width to an A4 page; the text flows onto more pages if needed
    pages.append(WordPage(layout, A4_PT[0] / layout.width, *A4_PT))

  if not any(page.layout.lines for page in pages):
    raise HTTPException(status_code=400, detail="No text was found in the images")
  document = await run_in_threadpool(build_docx, pages)
  return Response(
      content=document,
      media_type=DOCX_TYPE,
      headers={"Content-Disposition": 'attachment; filename="document.docx"'},
  )


@router.post(
    "/background-mask",
    response_class=Response,
    responses={200: {"content": {"image/png": {}}, "description": "The mask, as a PNG's transparency"}},
)
async def background_mask(file: Annotated[UploadFile, File()]):
  """Find the subject of a photo, to remove its background.

  Returns only a mask: a PNG of the same size, opaque on the subject and transparent
  elsewhere. The page sends a reduced copy of the photo and cuts out the original
  itself, so big photos keep their size and little data is sent either way.
  """
  data = await read_upload(file, IMAGE_TYPES, "an image file")
  try:
    mask = await run_in_threadpool(subject_mask, data)
  except NoSubject as exc:
    raise HTTPException(
        status_code=400, detail="No clear subject was found in this image. Try a photo where it stands out more."
    ) from exc
  except ImageTooLarge as exc:
    raise HTTPException(status_code=400, detail=f"The image is too large; the limit is {MAX_MEGAPIXELS} megapixels") from exc
  except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
    raise HTTPException(status_code=400, detail=f"Could not read image '{file.filename or 'image'}'") from exc
  return Response(content=mask, media_type="image/png")
