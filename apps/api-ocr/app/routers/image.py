import io
from dataclasses import asdict
from enum import StrEnum
from pathlib import PurePath
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image

from app.background import MAX_MEGAPIXELS, ImageTooLarge, NoSubject, subject_mask
from app.face import NoFace, find_faces
from app.language import Language, read_lines
from app.layout_pdf import (
  PageLayout,
  analyze_page,
  build_layout_pdf,
  even_light,
  straighten,
)
from app.ocr import crop_to_paper, lines_to_text, load_image, upscale_small
from app.pdf_fonts import PageSize
from app.pdf_ocr import TOO_MUCH_KHMER_IMAGES, Deadline, PdfError
from app.pdf_word import WordPage
from app.table_excel import XLSX_TYPE, Sheets, build_workbook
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


def _extract(data: bytes, language: Language) -> tuple[list[dict], Language]:
  image = load_image(data)
  larger = upscale_small(image)  # for Khmer, with its small marks
  lines, language = read_lines(image, language, khmer_image=larger)
  if language is Language.KHMER:
    scale = larger.width / image.width
    lines = [
        {
            "text": line["text"],
            "confidence": line["confidence"],
            "bbox": [[round(x / scale), round(y / scale)] for x, y in line["bbox"]],  # in the upload's pixels
        }
        for line in lines
    ]
  return lines, language


@router.post("/extract-text")
async def extract_text(
    file: Annotated[UploadFile, File()],
    language: Annotated[Language, Form()] = Language.AUTO,
):
  data = await read_upload(file, IMAGE_TYPES, "an image file")

  try:
    lines, language = await run_in_threadpool(_extract, data, language)
  except Exception as exc:
    raise HTTPException(status_code=400, detail=f"Could not process image: {exc}") from exc

  full_text = lines_to_text(lines)
  return {
      "service": "api-ocr",
      "language": language,  # the one it was read in
      "line_count": len(lines),
      "has_text": bool(full_text.strip()),
      "text": full_text,
      "lines": lines,
  }


class Layout(StrEnum):
  ORIGINAL = "original"  # text redrawn where it was: keeps alignment, tables, font sizes, colours
  FLOW = "flow"  # plain text reflowed into headings and paragraphs


class _ImageDeadline(Deadline):
  def check(self) -> None:
    try:
      super().check()
    except PdfError as exc:
      raise HTTPException(status_code=400, detail=str(exc)) from exc


def _deadline() -> Deadline:
  """Khmer is slow to read: stop before the connection closes, with a message."""
  return _ImageDeadline(message=TOO_MUCH_KHMER_IMAGES)


def _ocr_page(data: bytes, layout: Layout, language: Language = Language.AUTO) -> list[dict] | PageLayout:
  # Decode once, upright and level, so OCR coordinates and colour sampling refer
  # to the same pixels
  image = straighten(even_light(crop_to_paper(upscale_small(load_image(data)))))
  lines, _ = read_lines(image, language, words=layout is Layout.ORIGINAL)
  return analyze_page(image, lines) if layout is Layout.ORIGINAL else lines


@router.post(
    "/to-text-pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The PDF file"}},
)
async def to_text_pdf(
    files: Annotated[list[UploadFile], File(description="Images, in page order")],
    page_size: Annotated[PageSize, Form()] = PageSize.A4,
    layout: Annotated[Layout, Form()] = Layout.ORIGINAL,
    language: Annotated[Language, Form()] = Language.AUTO,
):
  """OCR one or more images and write their text as a PDF document (text only, no images).

  `original` keeps each line's position, size and colour plus table lines;
  `flow` rebuilds plain headings and paragraphs. `language` is what the text is in:
  `en-zh` (English, Chinese), `km` (Khmer, English) or `auto` (found out for each image).
  One page per image; images with no text are skipped.
  """
  if len(files) > MAX_TEXT_PDF_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_TEXT_PDF_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  pages = []
  deadline = _deadline()
  for name, data in images:
    with deadline.page():
      try:
        pages.append(await run_in_threadpool(_ocr_page, data, layout, language))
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
async def to_excel(
    files: Annotated[list[UploadFile], File(description="Images; one sheet each, or all on one sheet")],
    sheets: Annotated[Sheets, Form()] = Sheets.PER_PAGE,
    language: Annotated[Language, Form()] = Language.AUTO,
):
  """Rebuild the tables (and other text) in images as an Excel workbook.

  Rows and columns are kept, numbers become real numbers, and bold, text
  colours and cell shading are copied. One sheet per image, named after it,
  or all images on one sheet with the headings each repeats kept once.
  """
  if len(files) > MAX_TEXT_PDF_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_TEXT_PDF_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  pages = []
  deadline = _deadline()
  for name, data in images:
    with deadline.page():
      try:
        pages.append((PurePath(name).stem, await run_in_threadpool(_ocr_page, data, Layout.ORIGINAL, language)))
      except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read image '{name}'") from exc

  if not any(page.lines for _, page in pages):
    raise HTTPException(status_code=400, detail="No text was found in the images")
  workbook = await run_in_threadpool(build_workbook, pages, sheets)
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
async def to_word(
    files: Annotated[list[UploadFile], File(description="Images, in page order")],
    language: Annotated[Language, Form()] = Language.AUTO,
):
  """Read the text in images with OCR and rebuild it as an editable Word
  document: paragraphs, headings and tables. Each image starts a new page.
  `language`: `en-zh` (English, Chinese), `km` (Khmer, English) or `auto`
  (found out for each image).
  """
  if len(files) > MAX_TEXT_PDF_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_TEXT_PDF_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  pages = []
  deadline = _deadline()
  for name, data in images:
    with deadline.page():
      try:
        layout = await run_in_threadpool(_ocr_page, data, Layout.ORIGINAL, language)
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


def _face_positions(data: bytes) -> dict:
  with Image.open(io.BytesIO(data)) as header:  # reads the size, not the pixels
    if header.width * header.height > MAX_MEGAPIXELS * 1_000_000:
      raise ImageTooLarge
  image = load_image(data)
  faces = find_faces(image)
  return {"width": image.width, "height": image.height, "faces": len(faces), "face": asdict(faces[0])}


@router.post("/face")
async def face(file: Annotated[UploadFile, File()]):
  """Where the face is in a photo, for passport photos: the largest face's box, eyes,
  nose, mouth corners and chin, in the photo's pixels (upright). `faces` says how
  many were found, so the page can warn when there is more than one person.
  """
  data = await read_upload(file, IMAGE_TYPES, "an image file")
  try:
    return await run_in_threadpool(_face_positions, data)
  except NoFace as exc:
    raise HTTPException(
        status_code=400, detail="No face was found in this photo. Use a photo where your face is clearly visible, looking at the camera."
    ) from exc
  except ImageTooLarge as exc:
    raise HTTPException(status_code=400, detail=f"The image is too large; the limit is {MAX_MEGAPIXELS} megapixels") from exc
  except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
    raise HTTPException(status_code=400, detail=f"Could not read image '{file.filename or 'image'}'") from exc
