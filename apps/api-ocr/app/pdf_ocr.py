import os
import time
from collections.abc import Iterator
from contextlib import contextmanager

import pypdfium2 as pdfium
from PIL import Image

from app.khmer import has_khmer
from app.language import Language, read_lines
from app.layout_pdf import PageLayout, analyze_page, straighten
from app.ocr import lines_to_text

# Render resolution: 200 DPI balances OCR accuracy against time and memory.
RENDER_DPI = 200
# OCR takes roughly 1–3 s per page; API Gateway gives up after 29 s, so keep this low.
MAX_PAGES = int(os.getenv("OCR_PDF_MAX_PAGES", "10"))
# Khmer is slow to read (up to about 40 s for a page full of it): stop before the
# connection closes, which is after 60 s
READ_SECONDS = 45
MIN_TEXT = 20  # a page with fewer characters of its own text is a scan
TOO_MUCH_KHMER = "This PDF has too much Khmer text to convert at once. Split it into smaller parts first."
TOO_MUCH_KHMER_IMAGES = "These images have too much Khmer text to convert at once. Convert fewer at a time."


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


class Deadline:
  """When reading has to stop: before a page that would take longer than the
  slowest so far, when that would end after READ_SECONDS. Shared by the PDFs
  of one request."""

  def __init__(self, seconds: float = READ_SECONDS, message: str = TOO_MUCH_KHMER):
    self.end = time.monotonic() + seconds
    self.slowest = 0.0
    self.message = message

  def check(self) -> None:
    if time.monotonic() + self.slowest > self.end:
      raise PdfError(self.message)

  def took(self, seconds: float) -> None:
    self.slowest = max(self.slowest, seconds)

  @contextmanager
  def page(self):
    """Read one page (or image) in the block, if there's time for it."""
    self.check()
    start = time.monotonic()
    yield
    self.took(time.monotonic() - start)


def _page_languages(data: bytes, language: Language) -> list[Language]:
  """The language to read each page in. A page with its own text says whether
  there's Khmer on it (even when the PDF stores Khmer letters wrong), which is
  quicker than finding out from the picture; scans are found out from the picture."""
  pdf = _open(data)
  try:
    if language is not Language.AUTO:
      return [language] * len(pdf)
    languages = []
    for index in range(len(pdf)):
      page = pdf[index]
      try:
        text = page.get_textpage().get_text_range()
      finally:
        page.close()
      if len(text.strip()) < MIN_TEXT:
        languages.append(Language.AUTO)
      else:
        languages.append(Language.KHMER if has_khmer(text) else Language.ENGLISH_CHINESE)
    return languages
  finally:
    pdf.close()


def analyze_pdf(
    data: bytes, language: Language = Language.AUTO, deadline: Deadline | None = None
) -> list[tuple[str, PageLayout]]:
  """Layout analysis (lines, words, bold, colours, shading, borders) of every page,
  read in `language` (AUTO: found out for each page)."""
  deadline = deadline or Deadline()
  pages = []
  for number, image in enumerate(render_pages(data), start=1):
    if number == 1:  # render_pages has checked the PDF opens and isn't too long
      languages = _page_languages(data, language)
    with deadline.page():
      image = straighten(image)  # scanned pages are often slightly tilted
      lines, _ = read_lines(image, languages[number - 1], words=True)
      pages.append((f"Page {number}", analyze_page(image, lines)))
  return pages


def ocr_pdf(data: bytes, language: Language = Language.AUTO, deadline: Deadline | None = None) -> list[dict]:
  """Render each page to an image and OCR it, in `language` (AUTO: found out
  for each page). Returns one entry per page."""
  deadline = deadline or Deadline()
  pages = []
  for number, image in enumerate(render_pages(data), start=1):
    if number == 1:  # render_pages has checked the PDF opens and isn't too long
      languages = _page_languages(data, language)
    with deadline.page():
      lines, read_in = read_lines(image, languages[number - 1])
    pages.append({"page": number, "language": read_in, "text": lines_to_text(lines), "lines": lines})
  return pages
