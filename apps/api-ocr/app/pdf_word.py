"""Read PDF pages for conversion to Word.

Each page is turned into a PageLayout (the same structure OCR produces), so
one Word builder handles every source:

- Pages with real text (most PDFs made on a computer) are read directly with
  pdfplumber: exact words, fonts, sizes, bold / italic, colours, plus the
  shaded areas and lines that make up tables. Fast, and no OCR mistakes.
- Pages without text (scans, photos) are rendered and read with OCR, like the
  other OCR tools, in the language they're in.
- Khmer in pages with real text is read again from the rendered page: PDFs
  rarely store it right (letters are reordered and joined when drawn, and
  Word and browsers write the wrong letters back), while its position, font,
  size and colour are right.

A PDF can mix both: every page is checked on its own.
"""

import io
import re
import statistics
import time
from dataclasses import dataclass

import numpy as np
import pdfplumber
import pypdfium2 as pdfium

from app.khmer import has_khmer
from app.khmer_ocr import read_quad
from app.language import Language, read_lines
from app.layout_pdf import PageLayout, Shape, TextLine, Word, analyze_page, straighten
from app.pdf_ocr import MAX_PAGES, READ_SECONDS, RENDER_DPI, TOO_MUCH_KHMER, PdfError

MAX_DIGITAL_PAGES = 50  # pages with real text are quick to read
MIN_PAGE_CHARS = 20  # fewer characters than this: treat the page as a scan
KHMER_SCALE = 3.0  # pixels per point when reading Khmer again
KHMER_JOIN = 0.8  # Khmer words closer than this (× font size) are read as one
KHMER_PAD = 0.45  # Khmer reaches this far (× font size) above and below its text box
INK = 160  # darker than this (0–255) is ink
# Reading Khmer takes about 30 ms a letter on one CPU: more than this many
# letters (about a full page) wouldn't be read before the connection closes...
MAX_KHMER_LETTERS = 1500
# ...and whatever a PDF holds, reading stops after READ_SECONDS (scans can turn out to be Khmer)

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
  khmer_os = re.fullmatch(r"KhmerOS(\w*)", base.replace(" ", ""), re.IGNORECASE)
  if khmer_os:  # "KhmerOSsiemreap" → "Khmer OS Siemreap"
    rest = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", khmer_os.group(1))
    return f"Khmer OS {rest[:1].upper()}{rest[1:]}".strip()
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
  for curve in page.curves:
    # Browsers (Chrome, Edge) draw table borders as thin filled shapes, not lines
    width, height = curve["x1"] - curve["x0"], curve["bottom"] - curve["top"]
    if min(width, height) <= 2 < max(width, height):
      color = _rgb(curve.get("non_stroking_color") if curve.get("fill") else curve.get("stroking_color"))
      rules.append(Shape(curve["x0"], curve["top"], curve["x1"], curve["bottom"], color))

  return PageLayout(width=float(page.width), height=float(page.height), lines=lines, regions=regions, rules=rules)


# ---------- Khmer, read again ----------

# Letters a PDF couldn't name: control characters, "unknown" and private-use characters
UNREADABLE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd\ue000-\uf8ff]")


def _to_reread(word: Word) -> bool:
  return has_khmer(word.text) or bool(UNREADABLE.search(word.text))


def drop_unreadable(layout: PageLayout) -> None:
  """Remove what a PDF stored for letters it couldn't name (Word files can't hold it)."""
  for line in layout.lines:
    for word in line.words:
      word.text = UNREADABLE.sub("", word.text)
    line.words = [w for w in line.words if w.text.strip()]
    line.text = " ".join(w.text for w in line.words)
  layout.lines = [line for line in layout.lines if line.words]

def _borders(line: TextLine, rules: list[Shape]) -> list[float]:
  """Where table borders cross a line (x, points)."""
  top, bottom = line.quad[0][1], line.quad[2][1]
  return [
      (rule.x0 + rule.x1) / 2 for rule in rules
      if rule.x1 - rule.x0 <= 2 and rule.y0 < (top + bottom) / 2 < rule.y1
  ]


def _khmer_spans(line: TextLine, borders: list[float]) -> list[list[float]]:
  """[x0, x1] in points of each stretch of Khmer words in a line, not across table borders."""
  spans: list[list[float]] = []
  for word in sorted(line.words, key=lambda w: w.x0):
    if not _to_reread(word):
      continue
    if (
        spans and word.x0 - spans[-1][1] < KHMER_JOIN * (word.size or line.size)
        and not any(spans[-1][1] <= x <= word.x0 for x in borders)
    ):
      spans[-1][1] = max(spans[-1][1], word.x1)
    else:
      spans.append([word.x0, word.x1])
  return spans


def _band(line: TextLine, x0: float, x1: float, lines: list[TextLine]) -> tuple[float, float]:
  """How far up and down the Khmer of a line may reach, without reaching the next line."""
  top, bottom = line.quad[0][1], line.quad[2][1]
  y0, y1 = top - KHMER_PAD * line.size, bottom + KHMER_PAD * line.size
  for other in lines:
    if other is line or other.quad[1][0] <= x0 or other.quad[0][0] >= x1:
      continue
    other_top, other_bottom = other.quad[0][1], other.quad[2][1]
    if other_bottom <= (top + bottom) / 2:
      y0 = max(y0, (other_bottom + top) / 2)
    elif other_top >= (top + bottom) / 2:
      y1 = min(y1, (bottom + other_top) / 2)
  return y0, y1


def _widen(ink: np.ndarray, x0: int, x1: int, low: int, high: int, step: int) -> tuple[int, int]:
  """Grow [x0, x1] (pixels) while there's ink just beside it: letters the PDF left out."""
  columns = ink.any(axis=0)
  while x0 - step > low and columns[x0 - step : x0].any():
    x0 -= step
  while x1 + step < high and columns[x1 : x1 + step].any():
    x1 += step
  return x0, x1


def _in_time(deadline: float | None) -> None:
  if deadline is not None and time.monotonic() > deadline:
    raise PdfError(TOO_MUCH_KHMER)


def reread_khmer(layout: PageLayout, image: np.ndarray, scale: float, deadline: float | None = None) -> None:
  """Replace the Khmer words of each line with what the Khmer model reads there.

  `image` is the page as RGB at `scale` pixels per point. Other words keep the
  text the PDF has for them.
  """
  clean = image.copy()
  for rule in layout.rules:  # table borders would be read as letters
    clean[
        max(0, int(rule.y0 * scale) - 2) : int(rule.y1 * scale) + 3,
        max(0, int(rule.x0 * scale) - 2) : int(rule.x1 * scale) + 3,
    ] = 255
  ink = clean.min(axis=2) < INK

  for line in layout.lines:
    _in_time(deadline)
    borders = _borders(line, layout.rules)
    spans = _khmer_spans(line, borders)
    if not spans:
      continue
    others = [w for w in line.words if not _to_reread(w)]
    read: list[Word] = []
    for x0, x1 in spans:
      y0, y1 = _band(line, x0, x1, layout.lines)
      top, bottom = max(0, int(y0 * scale)), int(y1 * scale)
      box = slice(max(0, int(line.quad[0][1] * scale)), int(line.quad[2][1] * scale) + 1)
      # Up to the words before and after it, which the PDF has right, and table borders
      low = max([w.x1 for w in others if w.x1 <= x0] + [x for x in borders if x <= x0] + [0.0])
      high = min([w.x0 for w in others if w.x0 >= x1] + [x for x in borders if x >= x1] + [image.shape[1] / scale])
      left, right = _widen(
          ink[box], int(x0 * scale), int(x1 * scale), int(low * scale), int(high * scale),
          max(1, int(0.5 * line.size * scale)),
      )
      if read and left <= read[-1].x1 * scale:  # grew into the one before: read both as one
        left = int(read.pop().x0 * scale)
      quad = np.float32([[left - 2, top], [right + 2, top], [right + 2, bottom], [left - 2, bottom]])
      text, _ = read_quad(clean, quad)
      text = " ".join(text.split())
      first = next(w for w in line.words if _to_reread(w) and w.x0 >= x0 - 0.01)
      read.append(Word(
          text=text, x0=left / scale, x1=right / scale, bold=first.bold, italic=first.italic,
          font=first.font, size=first.size, color=first.color,
      ))
    words = [w for w in others if not any(r.x0 <= (w.x0 + w.x1) / 2 <= r.x1 for r in read)]
    words += [w for w in read if w.text]
    if words:
      line.words = sorted(words, key=lambda w: w.x0)
      line.text = " ".join(w.text for w in line.words)


def _render(pdf: pdfium.PdfDocument, index: int, scale: float):
  page = pdf[index]
  try:
    return page.render(scale=scale).to_pil()
  finally:
    page.close()


def _scanned_layout(pdf: pdfium.PdfDocument, index: int) -> PageLayout:
  image = straighten(_render(pdf, index, RENDER_DPI / 72))
  lines, _ = read_lines(image, Language.AUTO, words=True)
  return analyze_page(image, lines)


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
    letters = [sum(map(has_khmer, (c["text"] for c in page.chars))) if digital[n] else 0 for n, page in enumerate(pages)]
    khmer = [count > 0 for count in letters]
    if sum(letters) > MAX_KHMER_LETTERS:
      raise PdfError(TOO_MUCH_KHMER)
    to_read = digital.count(False) + khmer.count(True)
    if to_read > MAX_PAGES:
      raise PdfError(
          f"This PDF has {to_read} scanned or Khmer pages, which need text recognition; the maximum is "
          f"{MAX_PAGES}. Split it into smaller parts first."
      )

    rendered = pdfium.PdfDocument(data) if to_read else None
    deadline = time.monotonic() + READ_SECONDS
    try:
      result = []
      for index, page in enumerate(pages):
        if not digital[index] or khmer[index]:
          _in_time(deadline)
        width, height = float(page.width), float(page.height)
        if digital[index]:
          layout = digital_layout(page)
          if khmer[index]:
            image = np.asarray(_render(rendered, index, KHMER_SCALE).convert("RGB"))
            reread_khmer(layout, image, KHMER_SCALE, deadline)
          drop_unreadable(layout)
          result.append(WordPage(layout, 1.0, width, height))
        else:
          layout = _scanned_layout(rendered, index)
          result.append(WordPage(layout, width / layout.width, width, height))
      return result
    finally:
      if rendered is not None:
        rendered.close()
