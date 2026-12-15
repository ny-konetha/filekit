"""Read PDF pages for conversion to Word.

Each page is turned into a PageLayout (the same structure OCR produces), so
one Word builder handles every source:

- Pages with real text (most PDFs made on a computer) are read directly with
  pdfplumber: exact words, fonts, sizes, bold / italic, colours, plus the
  shaded areas and lines that make up tables. Fast, and no OCR mistakes.
- Pages without text (scans, photos) are rendered and read with OCR, like the
  other OCR tools.

A PDF can mix both: every page is checked on its own.
"""

import io
import re
import statistics
from dataclasses import dataclass

import pdfplumber
import pypdfium2 as pdfium

from app.layout_pdf import PageLayout, Shape, TextLine, Word, analyze_page, straighten
from app.ocr import run_ocr
from app.pdf_ocr import MAX_PAGES, RENDER_DPI, PdfError

MAX_DIGITAL_PAGES = 50  # pages with real text are quick to read
MIN_PAGE_CHARS = 20  # fewer characters than this: treat the page as a scan

BOLD = re.compile(r"bold|black|heavy|semibold|demibold|extrabold", re.IGNORECASE)
ITALIC = re.compile(r"italic|oblique", re.IGNORECASE)

# PDF font names → the font Word should use
FONT_FAMILIES = {
    "arial": "Arial", "helvetica": "Arial", "arialmt": "Arial", "liberationsans": "Arial",
    "times": "Times New Roman", "timesnewroman": "Times New Roman", "timesnewromanps": "Times New Roman",
    "liberationserif": "Times New Roman", "courier": "Courier New", "couriernew": "Courier New",
    "calibri": "Calibri", "cambria": "Cambria", "georgia": "Georgia", "verdana": "Verdana",
    "tahoma": "Tahoma", "segoeui": "Segoe UI", "garamond": "Garamond", "trebuchetms": "Trebuchet MS",
}


@dataclass
class WordPage:
  layout: PageLayout
  scale: float  # points per layout unit
  width_pt: float
  height_pt: float


def font_family(fontname: str) -> str:
  """'ABCDEF+Arial-BoldMT' → 'Arial'."""
  name = fontname.split("+", 1)[-1]
  base = re.split(r"[-,]", name, maxsplit=1)[0]
  key = re.sub(r"(MT|PS|PSMT|Std|Pro)$", "", base).replace(" ", "").lower()
  if key in FONT_FAMILIES:
    return FONT_FAMILIES[key]
  for prefix, family in FONT_FAMILIES.items():
    if key.startswith(prefix):
      return family
  # Split CamelCase: "OpenSans" → "Open Sans"
  return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", base) or "Calibri"


def _rgb(value) -> tuple[float, float, float]:
  """pdfplumber colour (grey, RGB or CMYK tuple) → RGB 0–1. Patterns and unknowns: black."""
  if isinstance(value, (int, float)):
    value = (value,)
  if not isinstance(value, (tuple, list)) or not all(isinstance(v, (int, float)) for v in value):
    return (0.0, 0.0, 0.0)
  if len(value) == 1:
    return (float(value[0]),) * 3
  if len(value) == 3:
    return (float(value[0]), float(value[1]), float(value[2]))
  if len(value) == 4:
    c, m, y, k = (float(v) for v in value)
    return ((1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k))
  return (0.0, 0.0, 0.0)


def _majority(values):
  return max(set(values), key=values.count)


def _lines(words: list[dict]) -> list[list[dict]]:
  """Group words into text lines by their vertical position."""
  rows: list[list[dict]] = []
  for word in sorted(words, key=lambda w: (w["top"] + w["bottom"]) / 2):
    middle = (word["top"] + word["bottom"]) / 2
    if rows:
      row = rows[-1]
      row_middle = statistics.median((w["top"] + w["bottom"]) / 2 for w in row)
      height = min(word["bottom"] - word["top"], statistics.median(w["bottom"] - w["top"] for w in row))
      if abs(middle - row_middle) < 0.5 * height:
        row.append(word)
        continue
    rows.append([word])
  return [sorted(row, key=lambda w: w["x0"]) for row in rows]


def digital_layout(page) -> PageLayout:
  words = page.extract_words(
      x_tolerance=1.5, y_tolerance=2, keep_blank_chars=False,
      extra_attrs=["fontname", "size", "non_stroking_color"],
  )
  lines = []
  for row in _lines(words):
    styled = [
        Word(
            text=w["text"], x0=w["x0"], x1=w["x1"],
            bold=bool(BOLD.search(w["fontname"])), italic=bool(ITALIC.search(w["fontname"])),
            font=font_family(w["fontname"]), size=float(w["size"]),
            color=_rgb(w.get("non_stroking_color")),
        )
        for w in row
    ]
    colors = [w.color for w in styled]
    top, bottom = min(w["top"] for w in row), max(w["bottom"] for w in row)
    x0, x1 = row[0]["x0"], max(w["x1"] for w in row)
    lines.append(TextLine(
        text=" ".join(w.text for w in styled),
        quad=[(x0, top), (x1, top), (x1, bottom), (x0, bottom)],
        color=_majority(colors),
        size=statistics.median(w.size for w in styled),
        baseline=0.0,
        bold=sum(w.bold for w in styled) * 2 > len(styled),
        words=styled,
    ))

  regions, rules = [], []
  page_area = float(page.width * page.height)
  for rect in page.rects:
    width, height = rect["x1"] - rect["x0"], rect["bottom"] - rect["top"]
    shape_color = _rgb(rect.get("non_stroking_color") if rect.get("fill") else rect.get("stroking_color"))
    shape = Shape(rect["x0"], rect["top"], rect["x1"], rect["bottom"], shape_color)
    if min(width, height) <= 2:
      rules.append(shape)  # a thin rectangle is a line: a border or divider
    elif rect.get("fill") and min(shape_color) < 0.97 and width * height < 0.9 * page_area:
      regions.append(shape)  # a shaded area (not white, not the whole page background)
    elif rect.get("stroke"):
      # An outlined box: its four sides are borders
      edges = [
          Shape(rect["x0"], rect["top"], rect["x1"], rect["top"], shape_color),
          Shape(rect["x0"], rect["bottom"], rect["x1"], rect["bottom"], shape_color),
          Shape(rect["x0"], rect["top"], rect["x0"], rect["bottom"], shape_color),
          Shape(rect["x1"], rect["top"], rect["x1"], rect["bottom"], shape_color),
      ]
      rules.extend(edges)
  for line in page.lines:
    rules.append(Shape(line["x0"], line["top"], line["x1"], line["bottom"], _rgb(line.get("stroking_color"))))

  return PageLayout(width=float(page.width), height=float(page.height), lines=lines, regions=regions, rules=rules)


def _scanned_layout(pdf: pdfium.PdfDocument, index: int) -> PageLayout:
  page = pdf[index]
  try:
    image = page.render(scale=RENDER_DPI / 72).to_pil()
  finally:
    page.close()
  image = straighten(image)
  return analyze_page(image, run_ocr(image, words=True))


def read_pdf_pages(data: bytes) -> list[WordPage]:
  try:
    document = pdfplumber.open(io.BytesIO(data))
  except Exception as exc:
    if "password" in str(exc).lower() or type(exc).__name__.startswith("PDFPassword"):
      raise PdfError("This PDF is password-protected. Remove the password (Unlock PDF) and try again.") from exc
    raise PdfError("Could not read the PDF file") from exc

  with document:
    pages = document.pages
    if not pages:
      raise PdfError("PDF has no pages")
    if len(pages) > MAX_DIGITAL_PAGES:
      raise PdfError(f"PDF has {len(pages)} pages; the maximum is {MAX_DIGITAL_PAGES}")
    digital = [len(page.chars) >= MIN_PAGE_CHARS for page in pages]
    scanned = digital.count(False)
    if scanned > MAX_PAGES:
      raise PdfError(
          f"This PDF has {scanned} scanned pages, which need text recognition; the maximum is {MAX_PAGES}. "
          "Split it into smaller parts first."
      )

    rendered = pdfium.PdfDocument(data) if scanned else None
    try:
      result = []
      for index, page in enumerate(pages):
        width, height = float(page.width), float(page.height)
        if digital[index]:
          result.append(WordPage(digital_layout(page), 1.0, width, height))
        else:
          layout = _scanned_layout(rendered, index)
          result.append(WordPage(layout, width / layout.width, width, height))
      return result
    finally:
      if rendered is not None:
        rendered.close()
