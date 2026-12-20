"""Plain text mode: typeset OCR text as reflowed paragraphs (no images, no original layout)."""

import io
import statistics
from dataclasses import dataclass, field
from xml.sax.saxutils import escape

from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import Flowable, PageBreak, Paragraph, SimpleDocTemplate

from app.khmer import clusters, draw_khmer, has_khmer, is_khmer
from app.pdf_fonts import (
  BOLD_FONTS,
  CID_FONT,
  KHMER_FONTS,
  PAGE_SIZES,
  PageSize,
  font_runs,
  is_cjk,
  run_width,
)

BODY_STYLE = ParagraphStyle("body", fontName="Helvetica", fontSize=11, leading=15, spaceAfter=8)
HEADING_STYLE = ParagraphStyle("heading", fontName="Helvetica-Bold", fontSize=15, leading=19, spaceBefore=4, spaceAfter=10)

# Layout heuristics, relative to the image's median text-line height
SAME_ROW = 0.5  # boxes whose centres are this close belong to one row
PARAGRAPH_GAP = 0.75  # a vertical gap larger than this starts a new paragraph
HEADING_SCALE = 1.35  # rows this much taller than normal are headings
# A row is wrapped prose (joined with the next row instead of keeping the line
# break) when it is a single text box at least this wide, relative to the
# widest single-box row...
FULL_WIDTH = 0.8
# ...and at least this long (CJK characters count double), so short list items
# and receipt lines keep their breaks
MIN_PROSE_LENGTH = 30
# Khmer has few spaces: wrap at the last one if that leaves the line at least this full,
# else between two letters
KHMER_WRAP_AT_SPACE = 0.7
KHMER_LEADING = 1.35  # extra line spacing, for vowels above and subscripts below


@dataclass
class Row:
  texts: list[tuple[float, str]]  # (x0, text) for each box in the row
  x0: float
  x1: float
  y0: float
  y1: float

  @property
  def height(self) -> float:
    return self.y1 - self.y0

  @property
  def width(self) -> float:
    return self.x1 - self.x0

  @property
  def text(self) -> str:
    return " ".join(text for _, text in sorted(self.texts))


@dataclass
class Block:
  heading: bool
  rows: list[Row] = field(default_factory=list)




def _group_rows(lines: list[dict]) -> list[Row]:
  """Merge OCR boxes that sit on the same visual line into rows, top to bottom."""
  boxes = []
  for line in lines:
    xs = [p[0] for p in line["bbox"]]
    ys = [p[1] for p in line["bbox"]]
    boxes.append((min(xs), max(xs), min(ys), max(ys), line["text"].strip()))
  boxes = [b for b in boxes if b[4]]
  boxes.sort(key=lambda b: (b[2] + b[3]) / 2)

  rows: list[Row] = []
  for x0, x1, y0, y1, text in boxes:
    centre, height = (y0 + y1) / 2, y1 - y0
    if rows:
      row = rows[-1]
      row_centre = (row.y0 + row.y1) / 2
      if abs(centre - row_centre) < SAME_ROW * min(height, row.height):
        row.texts.append((x0, text))
        row.x0, row.x1 = min(row.x0, x0), max(row.x1, x1)
        row.y0, row.y1 = min(row.y0, y0), max(row.y1, y1)
        continue
    rows.append(Row([(x0, text)], x0, x1, y0, y1))
  return rows


def _group_blocks(rows: list[Row]) -> list[Block]:
  """Split rows into headings and paragraphs using vertical gaps and text height."""
  typical = statistics.median(r.height for r in rows)
  blocks: list[Block] = []
  previous = None
  for row in rows:
    heading = row.height >= HEADING_SCALE * typical
    gap = row.y0 - previous.y1 if previous else 0
    if not blocks or heading != blocks[-1].heading or gap > PARAGRAPH_GAP * typical:
      blocks.append(Block(heading))
    blocks[-1].rows.append(row)
    previous = row
  return blocks


def _join(left: str, right: str) -> str:
  """Join two wrapped lines of prose."""
  if left.endswith("-") and right[:1].islower():
    return left[:-1] + right  # re-join a hyphenated word
  if (is_cjk(left[-1]) and is_cjk(right[0])) or (is_khmer(left[-1]) and is_khmer(right[0])):
    return left + right  # no spaces between words
  return f"{left} {right}"


def _to_markup(text: str) -> str:
  """Escape text for a Paragraph, switching to the CJK font where Helvetica lacks glyphs."""
  return "".join(
      f'<font name="{CID_FONT}">{escape(chunk)}</font>' if font == CID_FONT else escape(chunk)
      for font, chunk in font_runs(text)
  )


def _wraps_into_next(row: Row, following: Row, column_width: float) -> bool:
  """Does `row` look like a line of prose that wrapped onto `following`?"""
  if len(row.texts) > 1 or len(following.texts) > 1:
    return False  # multi-column rows (tables, label/value pairs) keep their breaks
  text = row.text
  length = sum(2 if is_cjk(ch) else 1 for ch in text)
  return (
      row.width >= FULL_WIDTH * column_width
      and length >= MIN_PROSE_LENGTH
      and not text.endswith(":")
  )


class KhmerParagraph(Flowable):
  """Wrapped text with Khmer in it (ReportLab's Paragraph can't place Khmer letters)."""

  def __init__(self, lines: list[str], style: ParagraphStyle):
    super().__init__()
    self.source, self.style = lines, style
    self.leading = style.leading * KHMER_LEADING
    self.spaceBefore, self.spaceAfter = style.spaceBefore, style.spaceAfter

  def _runs(self, text: str) -> list[tuple[str, str]]:
    bold = self.style.fontName.endswith("Bold")
    return [(BOLD_FONTS.get(font, font) if bold else font, chunk) for font, chunk in font_runs(text)]

  def _width(self, text: str) -> float:
    return sum(run_width(chunk, font, self.style.fontSize) for font, chunk in self._runs(text))

  def _wrap_line(self, text: str, width: float) -> list[str]:
    # Pieces that stay whole: a Khmer letter with its marks, a Latin word or number, a space
    pieces = []
    for cluster in clusters(text):
      whole = pieces and cluster != " " and pieces[-1] != " " and not any(is_khmer(c) or is_cjk(c) for c in cluster + pieces[-1])
      if whole:
        pieces[-1] += cluster
      else:
        pieces.append(cluster)
    lines, current = [], ""
    for piece in pieces:
      if current and self._width((current + piece).rstrip()) > width:
        before, space, after = current.rpartition(" ")
        if space and self._width(before) >= KHMER_WRAP_AT_SPACE * width:
          lines.append(before)
          current = after
        else:
          lines.append(current.rstrip())
          current = ""
        piece = piece if current else piece.lstrip()
      current += piece
    return [*lines, current.rstrip()] if current.strip() else lines

  def wrap(self, available_width: float, _available_height: float) -> tuple[float, float]:
    self.width = available_width
    self.lines = [part for line in self.source for part in self._wrap_line(line, available_width)]
    self.height = len(self.lines) * self.leading
    return self.width, self.height

  def split(self, _available_width: float, available_height: float) -> list[Flowable]:
    fits = int(available_height // self.leading)
    if not fits:
      return []
    if fits >= len(self.lines):
      return [self]
    return [KhmerParagraph(self.lines[:fits], self.style), KhmerParagraph(self.lines[fits:], self.style)]

  def draw(self) -> None:
    size = self.style.fontSize
    for number, line in enumerate(self.lines):
      x, y = 0.0, self.height - number * self.leading - size * 1.1
      text = self.canv.beginText(x, y)
      for font, chunk in self._runs(line):
        if font in KHMER_FONTS:
          x += draw_khmer(text, chunk, font, size, x, y)
        else:
          text.setTextOrigin(x, y)
          text.setFont(font, size)
          text.textOut(chunk)
          x += run_width(chunk, font, size)
      self.canv.drawText(text)


def _block_paragraph(block: Block, column_width: float) -> Flowable:
  # Rebuild the block's lines: wrapped prose is joined, other lines keep their break
  lines: list[str] = []
  for index, row in enumerate(block.rows):
    previous = block.rows[index - 1] if index else None
    if previous and not block.heading and _wraps_into_next(previous, row, column_width):
      lines[-1] = _join(lines[-1], row.text)
    else:
      lines.append(row.text)

  style = HEADING_STYLE if block.heading else BODY_STYLE
  if any(map(has_khmer, lines)):
    return KhmerParagraph(lines, style)
  markup = "<br/>".join(_to_markup(line) for line in lines)
  text = "".join(lines)
  if text and sum(is_cjk(ch) for ch in text) / len(text) > 0.3:
    style = ParagraphStyle(f"{style.name}-cjk", parent=style, wordWrap="CJK")
  return Paragraph(markup, style)


def layout_paragraphs(lines: list[dict]) -> list[Flowable]:
  """Turn one image's OCR lines into typeset paragraphs."""
  rows = _group_rows(lines)
  if not rows:
    return []
  blocks = _group_blocks(rows)
  # Width of a full line of text; multi-box rows (e.g. two columns) would overstate it
  single = [r.width for r in rows if len(r.texts) == 1]
  column_width = max(single or [r.width for r in rows])
  return [_block_paragraph(block, column_width) for block in blocks]


def build_text_pdf(pages: list[list[dict]], page_size: PageSize) -> bytes:
  """One section per image (each starting on a new page); images without text are skipped."""
  story = []
  for lines in pages:
    paragraphs = layout_paragraphs(lines)
    if not paragraphs:
      continue
    if story:
      story.append(PageBreak())
    story.extend(paragraphs)

  buffer = io.BytesIO()
  doc = SimpleDocTemplate(
      buffer,
      pagesize=PAGE_SIZES[page_size],
      leftMargin=2 * cm,
      rightMargin=2 * cm,
      topMargin=2 * cm,
      bottomMargin=2 * cm,
      title="Extracted text",
      creator="Filekit",
  )
  doc.build(story)
  return buffer.getvalue()
