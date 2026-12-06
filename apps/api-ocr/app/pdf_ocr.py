import os

import pypdfium2 as pdfium

from app.ocr import lines_to_text, run_ocr

# Render resolution: 200 DPI balances OCR accuracy against time and memory.
RENDER_DPI = 200
# OCR takes roughly 1–3 s per page; API Gateway gives up after 29 s, so keep this low.
MAX_PAGES = int(os.getenv("OCR_PDF_MAX_PAGES", "10"))


class PdfError(ValueError):
  """The PDF can't be processed (unreadable, encrypted, or too long)."""


def ocr_pdf(data: bytes) -> list[dict]:
  """Render each page to an image and OCR it. Returns one entry per page."""
  try:
    pdf = pdfium.PdfDocument(data)
  except pdfium.PdfiumError as exc:
    message = str(exc).lower()
    if "password" in message:
      raise PdfError("PDF is password-protected") from exc
    raise PdfError("Could not read the PDF file") from exc

  try:
    page_count = len(pdf)
    if page_count == 0:
      raise PdfError("PDF has no pages")
    if page_count > MAX_PAGES:
      raise PdfError(f"PDF has {page_count} pages; the maximum is {MAX_PAGES}")

    pages = []
    for index in range(page_count):
      page = pdf[index]
      try:
        # Render one page at a time to keep memory flat
        image = page.render(scale=RENDER_DPI / 72).to_pil()
      finally:
        page.close()
      lines = run_ocr(image)
      pages.append({"page": index + 1, "text": lines_to_text(lines), "lines": lines})
    return pages
  finally:
    pdf.close()
