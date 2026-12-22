import os
from collections.abc import Iterator

import pypdfium2 as pdfium
from PIL import Image

from app.layout_pdf import PageLayout, analyze_page, straighten
from app.ocr import lines_to_text, run_ocr

# Render resolution: 200 DPI balances OCR accuracy against time and memory.
RENDER_DPI = 200
# OCR takes roughly 1–3 s per page; API Gateway gives up after 29 s, so keep this low.
MAX_PAGES = int(os.getenv("OCR_PDF_MAX_PAGES", "10"))


class PdfError(ValueError):
  """The PDF can't be processed (unreadable, encrypted, or too long)."""


def _open(data: bytes) -> pdfium.PdfDocument:
  try:
    return pdfium.PdfDocument(data)
  except pdfium.PdfiumError as exc:
    message = str(exc).lower()
    if "password" in message:
      raise PdfError("This PDF is password-protected. Remove the password (Unlock PDF) and try again.") from exc
    raise PdfError("Could not read the PDF file") from exc


def count_pages(data: bytes) -> int:
  pdf = _open(data)
  try:
    return len(pdf)
  finally:
    pdf.close()


def render_pages(data: bytes) -> Iterator[Image.Image]:
  """Each page of a PDF as an image, one at a time (keeps memory flat)."""
  pdf = _open(data)
  try:
    page_count = len(pdf)
    if page_count == 0:
      raise PdfError("PDF has no pages")
    if page_count > MAX_PAGES:
      raise PdfError(f"PDF has {page_count} pages; the maximum is {MAX_PAGES}")
    for index in range(page_count):
      page = pdf[index]
      try:
        image = page.render(scale=RENDER_DPI / 72).to_pil()
      finally:
        page.close()
      yield image
  finally:
    pdf.close()


def ocr_pdf(data: bytes) -> list[dict]:
  """Render each page to an image and OCR it. Returns one entry per page."""
  pages = []
  for number, image in enumerate(render_pages(data), start=1):
    lines = run_ocr(image)
    pages.append({"page": number, "text": lines_to_text(lines), "lines": lines})
  return pages


def analyze_pdf(data: bytes) -> list[tuple[str, PageLayout]]:
  """Layout analysis (lines, words, bold, colours, shading, borders) of every page."""
  pages = []
  for number, image in enumerate(render_pages(data), start=1):
    image = straighten(image)  # scanned pages are often slightly tilted
    pages.append((f"Page {number}", analyze_page(image, run_ocr(image, words=True))))
  return pages
