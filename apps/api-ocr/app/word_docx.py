"""Page layouts → an editable Word document (.docx).

The goal is a document that's easy to edit, not a pixel copy: text flows in
real paragraphs and tables, so it can be typed into, re-wrapped and restyled.

1. Tables: rows of cells that line up in columns (the same detection as the
   Excel tool) become Word tables, with bold, colours and shading, and borders
   when the original has them.
2. Other text: lines that wrap within one paragraph are joined again; headings
   (different size or weight) and gaps start new paragraphs. Alignment,
   indentation and the vertical spacing are kept.
3. Text on the same line far apart (a label and its value) is kept on one line
   with tab stops at the original positions.
4. Each PDF page becomes a page (a section) of the same size.

Images and drawings aren't carried over.
"""

import io
import statistics
import unicodedata
from dataclasses import dataclass, field

from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

from app.khmer import has_khmer
from app.layout_pdf import Shape, TextLine, Word
from app.pdf_word import WordPage
from app.table_excel import Block, Cell, cell_value, page_blocks

DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

DEFAULT_FONT = "Calibri"
KHMER_FONT = "Khmer OS Siemreap"  # for Khmer read from a picture, where the font isn't known
DARK = 0.25  # text darker than this is written as automatic (black)
CELL_PAD = 2.5  # points of padding left and right inside table cells
TOUCHING_GAP = 0.1  # words closer than this (× font size) are joined without a space
SEGMENT_GAP = 2.0  # blank gaps wider than this (× font size) split a line into tab-separated parts
PARAGRAPH_GAP = 0.8  # vertical gaps wider than this (× font size) start a new paragraph
SIZE_CHANGE = 0.15  # font sizes differing by more than this share start a new paragraph
FULL_LINE = 0.8  # a line reaching this share of the text width wraps into the next one
MIN_MARGIN, MAX_MARGIN = 28.0, 90.0  # points


# ---------- Small helpers ----------

def _hex(color: tuple[float, float, float]) -> str:
  return "".join(f"{round(max(0.0, min(1.0, c)) * 255):02X}" for c in color)


def _is_dark(color: tuple[float, float, float]) -> bool:
  return max(color) < DARK


def _cjk(char: str) -> bool:
  return bool(char) and unicodedata.east_asian_width(char) in ("W", "F")


def _join(left: str, right: str) -> str:
  """Join wrapped lines: a space, except after a hyphenated break or between CJK characters."""
  if not left:
    return right
  if left.endswith("-") and len(left) > 1 and left[-2].isalpha() and right[:1].islower():
    return left[:-1] + right
  if _cjk(left[-1]) or _cjk(right[:1]):
    return left + right
  return f"{left} {right}"


def _box(line: TextLine) -> tuple[float, float, float, float]:
  xs, ys = [p[0] for p in line.quad], [p[1] for p in line.quad]
  return min(xs), min(ys), max(xs), max(ys)


def _words(line: TextLine) -> list[Word]:
  if line.words:
    return line.words
  x0, _, x1, _ = _box(line)
  return [Word(line.text, x0, x1, bold=line.bold)]


@dataclass
class Run:
  text: str
  bold: bool
  italic: bool
  size: float  # points
  color: tuple[float, float, float]
  font: str


@dataclass
class Segment:
  """Part of a visual row: words close together."""
  x0: float
  x1: float
  runs: list[Run] = field(default_factory=list)

  @property
  def text(self) -> str:
    return "".join(run.text for run in self.runs)


@dataclass
class VisualRow:
  y0: float
  y1: float
  size: float  # points
  bold: bool
  segments: list[Segment]

  @property
  def x0(self) -> float:
    return self.segments[0].x0

  @property
  def x1(self) -> float:
    return self.segments[-1].x1


@dataclass
class Paragraph:
  rows: list[VisualRow]
  align: str = "left"  # left, center, right

  @property
  def first(self) -> VisualRow:
    return self.rows[0]


# ---------- Layout → rows and paragraphs ----------

def _visual_rows(lines: list[TextLine], scale: float) -> list[VisualRow]:
  """Lines at the same height (OCR sometimes splits one) → rows of segments, in points."""
  ordered = sorted(lines, key=lambda line: (_box(line)[1] + _box(line)[3]) / 2)
  groups: list[list[TextLine]] = []
  for line in ordered:
    _, y0, _, y1 = _box(line)
    if groups:
      g_y0 = min(_box(l)[1] for l in groups[-1])
      g_y1 = max(_box(l)[3] for l in groups[-1])
      overlap = min(y1, g_y1) - max(y0, g_y0)
      if overlap > 0.5 * min(y1 - y0, g_y1 - g_y0):
        groups[-1].append(line)
        continue
    groups.append([line])

  rows = []
  for group in groups:
    words = sorted(
        ((word, line) for line in group for word in _words(line)),
        key=lambda pair: pair[0].x0,
    )
    sizes = [((word.size or line.size) * scale) for word, line in words]
    size = statistics.median(sizes)
    segments: list[Segment] = []
    for (word, line), word_size in zip(words, sizes):
      run = Run(
          word.text, word.bold or (line.bold and not line.words), word.italic,
          round(word_size * 2) / 2, word.color or line.color, word.font or DEFAULT_FONT,
      )
      x0, x1 = word.x0 * scale, word.x1 * scale
      if segments and x0 - segments[-1].x1 <= SEGMENT_GAP * size:
        segment = segments[-1]
        previous = segment.runs[-1]
        same = (previous.bold, previous.italic, previous.size, previous.color, previous.font) == (
            run.bold, run.italic, run.size, run.color, run.font)
        # Digital PDFs give exact positions: a word that touches the last one (a comma after
        # italics) takes no space. OCR word boxes are estimates, so there words always do.
        touching = bool(word.font) and x0 - segment.x1 < TOUCHING_GAP * size
        separator = "" if touching or (_cjk(previous.text[-1:]) and _cjk(run.text[:1])) else " "
        if same:
          previous.text += separator + run.text
        else:
          previous.text += separator
          segment.runs.append(run)
        segment.x1 = max(segment.x1, x1)
      else:
        segments.append(Segment(x0, x1, [run]))
    y0 = min(_box(line)[1] for line in group) * scale
    y1 = max(_box(line)[3] for line in group) * scale
    bold_letters = sum(len(r.text) for s in segments for r in s.runs if r.bold)
    letters = sum(len(r.text) for s in segments for r in s.runs) or 1
    rows.append(VisualRow(y0, y1, size, bold_letters * 2 > letters, segments))
  return rows


def _alignment(row: VisualRow, left: float, right: float) -> str:
  width = right - left
  if width <= 0 or len(row.segments) > 1:
    return "left"
  middle = (row.x0 + row.x1) / 2
  indent_left, indent_right = row.x0 - left, right - row.x1
  if indent_left > 0.1 * width and abs(middle - (left + right) / 2) < 0.05 * width and abs(indent_left - indent_right) < 0.1 * width:
    return "center"
  if indent_right < 0.03 * width and indent_left > 0.4 * width:
    return "right"
  return "left"


def _paragraphs(rows: list[VisualRow], left: float, right: float) -> list[Paragraph]:
  paragraphs: list[Paragraph] = []
  width = right - left
  for row in rows:
    align = _alignment(row, left, right)
    if paragraphs:
      paragraph = paragraphs[-1]
      last = paragraph.rows[-1]
      continues = (
          len(row.segments) == 1 and len(last.segments) == 1
          and paragraph.align == align == "left"
          and abs(row.size - last.size) <= SIZE_CHANGE * max(row.size, last.size)
          and row.bold == last.bold
          and row.y0 - last.y1 < PARAGRAPH_GAP * row.size
          and last.x1 - left >= FULL_LINE * width  # the previous line was full, so it wrapped
          and abs(row.x0 - paragraph.rows[-1].x0) < 1.5 * row.size + (2 * row.size if len(paragraph.rows) == 1 else 0)
      )
      if continues:
        paragraph.rows.append(row)
        continue
    paragraphs.append(Paragraph([row], align))
  return paragraphs


# ---------- Writing ----------

def _apply(run_obj, run: Run) -> None:
  run_obj.bold = run.bold or None
  run_obj.italic = run.italic or None
  run_obj.font.size = Pt(max(4.0, min(run.size, 96.0)))
  if run.font != DEFAULT_FONT:
    run_obj.font.name = run.font
  if not _is_dark(run.color):
    run_obj.font.color.rgb = RGBColor.from_string(_hex(run.color))
  if has_khmer(run.text):
    _complex_script(run_obj, run)


def _complex_script(run_obj, run: Run) -> None:
  """Word draws Khmer with a run's complex-script font, size, bold and italic,
  which are set apart from the others."""
  rpr = run_obj._element.get_or_add_rPr()
  fonts = rpr.get_or_add_rFonts()
  fonts.set(qn("w:cs"), run.font if run.font != DEFAULT_FONT else KHMER_FONT)
  if run.bold:
    rpr.get_or_add_bCs()
  if run.italic:
    rpr.get_or_add_iCs()
  size = OxmlElement("w:szCs")  # Word wants it right after w:sz
  size.set(qn("w:val"), rpr.find(qn("w:sz")).get(qn("w:val")))
  rpr.find(qn("w:sz")).addnext(size)


def _write_paragraph(doc, paragraph: Paragraph, left: float, previous_bottom: float | None) -> float:
  first = paragraph.first
  p = doc.add_paragraph()
  fmt = p.paragraph_format
  fmt.space_after = Pt(0)
  if previous_bottom is not None:
    gap = first.y0 - previous_bottom
    fmt.space_before = Pt(max(0.0, min(gap - 0.2 * first.size, 48.0)))
  if paragraph.align == "center":
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
  elif paragraph.align == "right":
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
  else:
    indent = first.x0 - left
    if len(paragraph.rows) > 1:
      body = paragraph.rows[1].x0 - left
      if body > 3:
        fmt.left_indent = Pt(body)
      if abs(indent - body) > 3:
        fmt.first_line_indent = Pt(indent - max(body, 0))
    elif indent > 3:
      fmt.left_indent = Pt(indent)

  if len(first.segments) > 1:
    # Label and value on one line: tab stops at the original positions
    base = first.x0 - left if paragraph.align == "left" else 0
    for segment in first.segments[1:]:
      fmt.tab_stops.add_tab_stop(Pt(max(1.0, segment.x0 - left - max(base, 0))))
    for i, segment in enumerate(first.segments):
      if i:
        p.add_run("\t")
      for run in segment.runs:
        _apply(p.add_run(run.text), run)
    return paragraph.rows[-1].y1

  # One flowing paragraph: join the wrapped lines (spacing within a line is already right)
  runs: list[Run] = []
  for row in paragraph.rows:
    for i, run in enumerate(row.segments[0].runs):
      text = run.text
      if runs and i == 0:
        joined = _join(runs[-1].text, text)
        runs[-1].text = joined[: len(joined) - len(text)]
      style = (run.bold, run.italic, run.size, run.color, run.font)
      if runs and (runs[-1].bold, runs[-1].italic, runs[-1].size, runs[-1].color, runs[-1].font) == style:
        runs[-1].text += text
      else:
        runs.append(Run(text, run.bold, run.italic, run.size, run.color, run.font))
  for run in runs:
    _apply(p.add_run(run.text), run)
  return paragraph.rows[-1].y1


def _shade(cell, color: tuple[float, float, float]) -> None:
  shading = OxmlElement("w:shd")
  shading.set(qn("w:val"), "clear")
  shading.set(qn("w:color"), "auto")
  shading.set(qn("w:fill"), _hex(color))
  cell._tc.get_or_add_tcPr().append(shading)


def _cell_margins(table, pad: float) -> None:
  margins = OxmlElement("w:tblCellMar")
  for side in ("left", "right"):
    element = OxmlElement(f"w:{side}")
    element.set(qn("w:w"), str(round(pad * 20)))  # twentieths of a point
    element.set(qn("w:type"), "dxa")
    margins.append(element)
  table._tbl.tblPr.append(margins)


def _block_box(block: Block) -> tuple[float, float, float, float]:
  return (
      min(col[0] for col in block.columns), block.rows[0].y0,
      max(col[1] for col in block.columns), block.rows[-1].y1,
  )


def _has_borders(box: tuple[float, float, float, float], rules: list[Shape]) -> bool:
  x0, y0, x1, y1 = box
  pad = 3.0
  inside = [r for r in rules if r.x1 >= x0 - pad and r.x0 <= x1 + pad and r.y1 >= y0 - pad and r.y0 <= y1 + pad]
  return len(inside) >= 2


def _cell_style(cell: Cell, lines: list[TextLine]) -> tuple[float, str, bool]:
  """Font size (layout units), font family and italic of the text in a cell."""
  x, y = (cell.x0 + cell.x1) / 2, (cell.y0 + cell.y1) / 2
  for line in lines:
    lx0, ly0, lx1, ly1 = _box(line)
    if lx0 - 1 <= x <= lx1 + 1 and ly0 - 1 <= y <= ly1 + 1:
      inside = [w for w in line.words if w.x1 >= cell.x0 - 1 and w.x0 <= cell.x1 + 1] or line.words
      word = inside[0] if inside else None
      size = (word.size if word and word.size else line.size)
      return size, (word.font if word and word.font else DEFAULT_FONT), bool(word and word.italic)
  return 0.75 * cell.height, DEFAULT_FONT, False


def _column_groups(block: Block) -> list[list[int]]:
  """Join neighbouring columns that never both hold text in the same row.

  A header like "Qty" starts left of the right-aligned numbers below it, so the two
  are found as separate columns; in the document they belong in one.
  """
  used = [{cell.column for cell in row.cells} for row in block.rows]
  groups: list[list[int]] = []
  for c in range(len(block.columns)):
    if groups and not any(c in row and any(g in row for g in groups[-1]) for row in used):
      groups[-1].append(c)
    else:
      groups.append([c])
  return groups


def _write_table(doc, block: Block, page: WordPage, width_pt: float) -> float:
  layout, scale = page.layout, page.scale
  groups = _column_groups(block)
  column_of = {c: g for g, group in enumerate(groups) for c in group}
  columns = len(groups)
  table = doc.add_table(rows=len(block.rows), cols=columns)
  table.alignment = WD_TABLE_ALIGNMENT.LEFT
  table.autofit = False
  if _has_borders(_block_box(block), layout.rules):
    table.style = "Table Grid"
  _cell_margins(table, CELL_PAD)

  # Column widths: each column's share of the table, from the original positions
  edges = [block.columns[group[0]][0] for group in groups] + [block.columns[-1][1]]
  spans = [max(1.0, edges[i + 1] - edges[i]) for i in range(columns)]
  total = sum(spans)
  # The original text runs right up to its column edges: add room for the cell padding
  widths = [Pt(width_pt * span / total + 2 * CELL_PAD) for span in spans]

  for r, row in enumerate(block.rows):
    by_column: dict[int, list[Cell]] = {}
    for cell in row.cells:
      by_column.setdefault(column_of[cell.column], []).append(cell)
    for c in range(columns):
      target = table.cell(r, c)
      target.width = widths[c]
      cells = by_column.get(c)
      if not cells:
        continue
      text = " ".join(cell.text for cell in cells)
      first = cells[0]
      paragraph = target.paragraphs[0]
      paragraph.paragraph_format.space_after = Pt(0)
      value, _ = cell_value(text)
      if isinstance(value, (int, float)):
        paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
      size, font, italic = _cell_style(first, layout.lines)
      run = paragraph.add_run(text)
      _apply(run, Run(text, first.bold, italic, round(size * scale * 2) / 2, first.color, font))
      if first.fill is not None:
        _shade(target, first.fill)
  return block.rows[-1].y1 * scale


def _set_page(section, page: WordPage, left: float, right: float, top: float) -> None:
  section.page_width = Pt(page.width_pt)
  section.page_height = Pt(page.height_pt)
  section.orientation = WD_ORIENT.LANDSCAPE if page.width_pt > page.height_pt else WD_ORIENT.PORTRAIT
  section.left_margin = Pt(left)
  section.right_margin = Pt(right)
  section.top_margin = Pt(top)
  section.bottom_margin = Pt(36)


def _write_page(doc, section, page: WordPage) -> None:
  layout, scale = page.layout, page.scale
  lines = [line for line in layout.lines if line.text.strip()]
  if lines:
    left_px = min(_box(line)[0] for line in lines)
    right_px = max(_box(line)[2] for line in lines)
    top_px = min(_box(line)[1] for line in lines)
  else:
    left_px, right_px, top_px = 0, layout.width, 0
  margin_left = max(MIN_MARGIN, min(MAX_MARGIN, left_px * scale))
  margin_right = max(MIN_MARGIN, min(MAX_MARGIN, page.width_pt - right_px * scale))
  margin_top = max(MIN_MARGIN, min(72.0, top_px * scale))
  _set_page(section, page, margin_left, margin_right, margin_top)
  if not lines:
    return
  text_left = margin_left
  text_right = page.width_pt - margin_right
  content_width = text_right - text_left

  # Tables first: the lines inside them are written as table cells
  tables = [b for b in page_blocks(layout) if len(b.columns) > 1 and len(b.rows) > 1]
  boxes = [_block_box(b) for b in tables]

  def in_table(line: TextLine) -> int | None:
    x0, y0, x1, y1 = _box(line)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for i, (bx0, by0, bx1, by1) in enumerate(boxes):
      if bx0 - 1 <= cx <= bx1 + 1 and by0 - 1 <= cy <= by1 + 1:
        return i
    return None

  # Walk down the page: runs of ordinary lines become paragraphs, tables are written where they start
  items: list[tuple[float, str, object]] = []
  free = [line for line in lines if in_table(line) is None]
  for row in _visual_rows(free, scale):
    items.append((row.y0, "row", row))
  for block, box in zip(tables, boxes):
    items.append((box[1] * scale, "table", block))
  items.sort(key=lambda item: item[0])

  previous_bottom: float | None = None
  pending: list[VisualRow] = []

  def flush() -> None:
    nonlocal previous_bottom
    for paragraph in _paragraphs(pending, text_left, text_right):
      previous_bottom = _write_paragraph(doc, paragraph, text_left, previous_bottom)
    pending.clear()

  for _, kind, item in items:
    if kind == "row":
      pending.append(item)
      continue
    flush()
    block_top = _block_box(item)[1] * scale
    if previous_bottom is not None and block_top - previous_bottom > 6:
      spacer = doc.add_paragraph()
      spacer.paragraph_format.space_after = Pt(0)
      spacer.paragraph_format.space_before = Pt(min(block_top - previous_bottom - 12, 36) if block_top - previous_bottom > 12 else 0)
    box_x0, _, box_x1, _ = _block_box(item)
    table_width = min(content_width, max(72.0, (box_x1 - box_x0) * scale + 12))
    previous_bottom = _write_table(doc, item, page, table_width)
  flush()


def build_docx(pages: list[WordPage]) -> bytes:
  doc = Document()
  normal = doc.styles["Normal"]
  normal.font.name = DEFAULT_FONT
  normal.font.size = Pt(11)
  normal.paragraph_format.space_after = Pt(0)
  doc.core_properties.author = "Filekit"
  # The template starts with one empty paragraph: remove it
  body = doc.element.body
  for paragraph in list(body.iterchildren(qn("w:p"))):
    body.remove(paragraph)

  for index, page in enumerate(pages):
    section = doc.sections[0] if index == 0 else doc.add_section(WD_SECTION.NEW_PAGE)
    _write_page(doc, section, page)

  buffer = io.BytesIO()
  doc.save(buffer)
  return buffer.getvalue()
