"""Tables to Excel: rebuild the rows and columns of a page as a spreadsheet.

The page is first analysed like the "original layout" text PDF (OCR lines with
words, bold, colours, shaded areas, ruling lines). Then:

1. Cells: each OCR line is split into cells at wide blank gaps and at table
   borders that cross it.
2. Rows: cells at the same height form a row.
3. Columns: consecutive rows with several cells form a table block; their cells
   are lined up into columns by horizontal overlap.
4. The sheet gets one spreadsheet row per text row. Numbers become real numbers
   ("1,221.00" → 1221.00, "10%" → 10%), and bold, text colour and cell shading
   are kept.
"""

import io
import re
import statistics
from dataclasses import dataclass, field

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from app.layout_pdf import PageLayout, Shape, TextLine

XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

CELL_GAP = 1.2  # blank gaps wider than this (× line height) split a line into cells
ROW_OVERLAP = 0.5  # cells sharing this much of their height are on the same row
BLOCK_FIT = 0.5  # a row joins a table block when this share of its cells fit its columns
SECTION_GAP = 1.2  # vertical gaps wider than this (× row height) leave a blank spreadsheet row
MAX_COLUMN_WIDTH = 60  # characters
MIN_COLUMN_WIDTH = 6
DARK = 0.25  # text colours darker than this are written as the default black


@dataclass
class Cell:
  text: str
  x0: float
  x1: float
  y0: float
  y1: float
  bold: bool = False
  color: tuple[float, float, float] = (0.0, 0.0, 0.0)
  fill: tuple[float, float, float] | None = None
  column: int = 0

  @property
  def height(self) -> float:
    return self.y1 - self.y0

  @property
  def centre_x(self) -> float:
    return (self.x0 + self.x1) / 2


@dataclass
class Row:
  cells: list[Cell]

  @property
  def y0(self) -> float:
    return min(c.y0 for c in self.cells)

  @property
  def y1(self) -> float:
    return max(c.y1 for c in self.cells)

  @property
  def height(self) -> float:
    return statistics.median(c.height for c in self.cells)


@dataclass
class Block:
  """Consecutive rows whose cells line up in columns (a table), or a single row."""
  rows: list[Row] = field(default_factory=list)
  columns: list[list[float]] = field(default_factory=list)  # [x0, x1] per column, left to right


# ---------- Page → cells → rows ----------

def _crosses(rule: Shape, x0: float, x1: float, y: float) -> bool:
  """Does a vertical table border run between x0 and x1 at height y?"""
  vertical = rule.y1 - rule.y0 > rule.x1 - rule.x0
  return vertical and x0 <= (rule.x0 + rule.x1) / 2 <= x1 and rule.y0 <= y <= rule.y1


def _line_cells(line: TextLine, rules: list[Shape]) -> list[Cell]:
  xs, ys = [p[0] for p in line.quad], [p[1] for p in line.quad]
  y0, y1 = min(ys), max(ys)
  if not line.words:
    return [Cell(line.text, min(xs), max(xs), y0, y1, line.bold, line.color)]

  height, middle = y1 - y0, (y0 + y1) / 2
  groups = [[line.words[0]]]
  for before, word in zip(line.words, line.words[1:]):
    wide_gap = word.x0 - before.x1 > CELL_GAP * height
    border = any(_crosses(rule, before.x1, word.x0, middle) for rule in rules)
    if wide_gap or border:
      groups.append([word])
    else:
      groups[-1].append(word)

  cells = []
  for words in groups:
    letters = sum(len(w.text) for w in words)
    bold_letters = sum(len(w.text) for w in words if w.bold)
    cells.append(Cell(
        " ".join(w.text for w in words), words[0].x0, words[-1].x1, y0, y1,
        bold=bold_letters * 2 > letters, color=line.color,
    ))
  return cells


def _shading(cell: Cell, regions: list[Shape]) -> tuple[float, float, float] | None:
  """Fill colour of the smallest shaded area around the cell's centre."""
  x, y = cell.centre_x, (cell.y0 + cell.y1) / 2
  around = [r for r in regions if r.x0 <= x <= r.x1 and r.y0 <= y <= r.y1]
  if not around:
    return None
  return min(around, key=lambda r: (r.x1 - r.x0) * (r.y1 - r.y0)).color


def _rows(cells: list[Cell]) -> list[Row]:
  rows: list[Row] = []
  for cell in sorted(cells, key=lambda c: (c.y0 + c.y1) / 2):
    if rows:
      row = rows[-1]
      overlap = min(cell.y1, row.y1) - max(cell.y0, row.y0)
      if overlap >= ROW_OVERLAP * min(cell.height, row.height):
        row.cells.append(cell)
        continue
    rows.append(Row([cell]))
  for row in rows:
    row.cells.sort(key=lambda c: c.x0)
  return rows


# ---------- Rows → table blocks with columns ----------

def _overlaps(cell: Cell, column: list[float]) -> bool:
  return min(cell.x1, column[1]) - max(cell.x0, column[0]) > 0


def _fits(row: Row, block: Block) -> bool:
  if len(row.cells) < 2:
    return False  # a single text line ends the table
  matches = [[i for i, col in enumerate(block.columns) if _overlaps(c, col)] for c in row.cells]
  firsts = [m[0] for m in matches if m]
  if len(firsts) != len(set(firsts)):
    return False  # two of its cells would land in one column: a different layout
  return len(firsts) >= BLOCK_FIT * len(row.cells)


def _place(row: Row, block: Block) -> None:
  """Assign the row's cells to the block's columns, adding columns where needed."""
  for cell in row.cells:
    matches = [i for i, col in enumerate(block.columns) if _overlaps(cell, col)]
    if len(matches) == 1:
      col = block.columns[matches[0]]
      col[0], col[1] = min(col[0], cell.x0), max(col[1], cell.x1)
    elif not matches:
      block.columns.append([cell.x0, cell.x1])
      block.columns.sort()
  block.rows.append(row)


def _assign_columns(block: Block) -> None:
  for row in block.rows:
    for cell in row.cells:
      matches = [i for i, col in enumerate(block.columns) if _overlaps(cell, col)]
      # A cell spanning several columns (e.g. a title over the table) goes in the first
      cell.column = matches[0] if matches else min(
          range(len(block.columns)), key=lambda i: abs(sum(block.columns[i]) / 2 - cell.centre_x)
      )


def _blocks(rows: list[Row]) -> list[Block]:
  blocks: list[Block] = []
  for row in rows:
    current = blocks[-1] if blocks else None
    if current and len(current.rows[-1].cells) >= 2 and _fits(row, current):
      _place(row, current)
    else:
      block = Block()
      _place(row, block)
      blocks.append(block)
  for block in blocks:
    _assign_columns(block)
  return blocks


def page_blocks(page: PageLayout) -> list[Block]:
  cells = [cell for line in page.lines if line.text.strip() for cell in _line_cells(line, page.rules)]
  for cell in cells:
    cell.fill = _shading(cell, page.regions)
  return _blocks(_rows(cells))


# ---------- Values ----------

NUMBER = re.compile(r"^(?P<sign>[-+]?)(?P<int>\d{1,3}(?:,\d{3})+|\d+)(?P<dec>\.\d+)?$")
PERCENT = re.compile(r"^(?P<num>[-+]?\d+(?:\.\d+)?)\s?%$")
CURRENCY = "$€£¥฿₩₹"


def cell_value(text: str) -> tuple[object, str | None]:
  """The value to store, and its Excel number format (None: keep the default).

  Only unambiguous numbers are converted. Text that merely looks numeric stays
  text: codes with leading zeros ("082 345"), dates ("25/01/2030") and comma
  decimals ("100,00").
  """
  value = text.strip()
  symbol = ""
  if value[:1] in CURRENCY:
    symbol, value = value[0], value[1:].strip()

  if not symbol and (match := PERCENT.match(value)):
    number = float(match["num"])
    decimals = len(match["num"].split(".")[1]) if "." in match["num"] else 0
    return number / 100, "0" + ("." + "0" * decimals if decimals else "") + "%"

  match = NUMBER.match(value)
  if not match:
    return text, None
  digits = match["int"].replace(",", "")
  if len(digits) > 1 and digits.startswith("0"):
    return text, None  # an ID or phone number
  if len(digits) > 15:
    return text, None  # beyond Excel's precision (e.g. an account number)

  decimals = len(match["dec"]) - 1 if match["dec"] else 0
  number = float(match["sign"] + digits + (match["dec"] or ""))
  if not decimals and not symbol:
    number = int(number)
  grouping = "," in match["int"]
  number_format = ("#,##0" if grouping else "0") + ("." + "0" * decimals if decimals else "")
  if symbol:
    number_format = f'"{symbol}"{number_format}'
  elif not grouping and not decimals:
    number_format = None
  return number, number_format


# ---------- Workbook ----------

def _hex(color: tuple[float, float, float]) -> str:
  return "".join(f"{round(max(0.0, min(1.0, c)) * 255):02X}" for c in color)


def _write_sheet(sheet, blocks: list[Block]) -> None:
  widths: dict[int, float] = {}
  row_number = 0
  previous: Row | None = None
  for block in blocks:
    for row in block.rows:
      # Keep visible gaps between sections, but not between the rows of one table
      if previous is not None and row is block.rows[0]:
        gap = row.y0 - previous.y1
        if gap > SECTION_GAP * max(row.height, previous.height):
          row_number += 1
      row_number += 1
      previous = row

      by_column: dict[int, list[Cell]] = {}
      for cell in row.cells:
        by_column.setdefault(cell.column, []).append(cell)
      for column, cells in by_column.items():
        text = " ".join(c.text for c in cells)
        value, number_format = cell_value(text)
        target = sheet.cell(row=row_number, column=column + 1, value=value)
        first = cells[0]
        color = None if max(first.color) < DARK else _hex(first.color)
        target.font = Font(bold=first.bold, color=color)
        if first.fill is not None:
          target.fill = PatternFill("solid", fgColor=_hex(first.fill))
        if number_format:
          target.number_format = number_format
        if len(block.columns) > 1:
          # Single-cell rows (headings, paragraphs) overflow into empty cells
          # instead: they don't set the column width
          widths[column] = max(widths.get(column, 0), len(text))
          if len(text) > MAX_COLUMN_WIDTH:
            target.alignment = Alignment(wrap_text=True, vertical="top")

  for column, width in widths.items():
    sheet.column_dimensions[get_column_letter(column + 1)].width = max(
        MIN_COLUMN_WIDTH, min(MAX_COLUMN_WIDTH, width * 1.15 + 2)
    )


def _sheet_title(name: str, used: set[str]) -> str:
  # Excel: at most 31 characters, none of []:*?/\, unique per workbook
  base = re.sub(r"[\[\]:*?/\\]", " ", name).strip()[:31] or "Sheet"
  title, n = base, 2
  while title.lower() in used:
    suffix = f" ({n})"
    title, n = base[: 31 - len(suffix)] + suffix, n + 1
  used.add(title.lower())
  return title


def build_workbook(pages: list[tuple[str, PageLayout]]) -> bytes:
  """One sheet per page (named after it); pages without text are skipped."""
  workbook = Workbook()
  workbook.remove(workbook.active)
  used: set[str] = set()
  for name, page in pages:
    if not page.lines:
      continue
    sheet = workbook.create_sheet(_sheet_title(name, used))
    _write_sheet(sheet, page_blocks(page))
  workbook.properties.creator = "Filekit"
  buffer = io.BytesIO()
  workbook.save(buffer)
  return buffer.getvalue()
