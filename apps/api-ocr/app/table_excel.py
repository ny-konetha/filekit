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
from enum import StrEnum

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from app.layout_pdf import PageLayout, Shape, TextLine


class Sheets(StrEnum):
  PER_PAGE = "per-page"  # one sheet per page
  ONE = "one"  # all pages on one sheet


XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

CELL_GAP = 1.2  # blank gaps wider than this (× line height) split a line into cells
ROW_OVERLAP = 0.5  # cells sharing this much of their height are on the same row
BLOCK_FIT = 0.5  # a row joins a table block when this share of its cells fit its columns
WRAP_GAP = 0.6  # a lone line closer than this (× row height) under a table row continues one of its cells
JOIN_GAP = 0.5  # columns closer than this (× row height) that never share a row are one column
HEADING_GAP = 1.2  # ...or this, when one is only a heading and the other has no heading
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


def _join_split_columns(block: Block) -> None:
  """One column for a header and the values under it that are aligned differently.

  A left-aligned "Debit" over right-aligned amounts overlaps few of them, so each
  side gets a column of its own. Two neighbouring columns that never both have
  text in the same row, with hardly any space between them, are one column; a
  heading with nothing under it beside values with no heading may be further away.
  """
  if len(block.rows) < 2:
    return
  height = statistics.median(row.height for row in block.rows)
  joined = True
  while joined:
    joined = False
    _assign_columns(block)
    used = [{cell.column for cell in row.cells} for row in block.rows]
    for i in range(len(block.columns) - 1):
      left, right = block.columns[i], block.columns[i + 1]
      if any(i in u and i + 1 in u for u in used):
        continue
      rows_of = [{n for n, u in enumerate(used) if column in u} for column in (i, i + 1)]
      heading_and_values = {0} in rows_of and any(0 not in rows and rows for rows in rows_of)
      if right[0] - left[1] > (HEADING_GAP if heading_and_values else JOIN_GAP) * height:
        continue
      block.columns[i] = [min(left[0], right[0]), max(left[1], right[1])]
      del block.columns[i + 1]
      joined = True
      break


def _assign_columns(block: Block) -> None:
  for row in block.rows:
    for cell in row.cells:
      matches = [i for i, col in enumerate(block.columns) if _overlaps(cell, col)]
      # A cell spanning several columns (e.g. a title over the table) goes in the first
      cell.column = matches[0] if matches else min(
          range(len(block.columns)), key=lambda i: abs(sum(block.columns[i]) / 2 - cell.centre_x)
      )


def _continued_cell(row: Row, block: Block) -> Cell | None:
  """The cell of the block's last row that this lone line continues, if it does.

  A long description often wraps onto a second line inside its column ("Salary
  DECEMBER ACME" / "TRADING CO LTD"). That line is part of the cell above, not
  the end of the table. Numbers never continue a cell, and the first column (a
  date, an item number) doesn't wrap this way.
  """
  above = block.rows[-1]
  if len(row.cells) != 1 or len(above.cells) < 2:
    return None
  cell = row.cells[0]
  if cell.y0 - above.y1 > WRAP_GAP * above.height or not isinstance(cell_value(cell.text)[0], str):
    return None
  matches = [i for i, col in enumerate(block.columns) if _overlaps(cell, col)]
  if len(matches) != 1 or matches[0] == 0:
    return None
  column = block.columns[matches[0]]
  targets = [c for c in above.cells if _overlaps(c, column)]
  if len(targets) != 1 or not isinstance(cell_value(targets[0].text)[0], str):
    return None
  return targets[0]


def _blocks(rows: list[Row]) -> list[Block]:
  blocks: list[Block] = []
  for row in rows:
    current = blocks[-1] if blocks else None
    if current and (target := _continued_cell(row, current)):
      target.text += " " + row.cells[0].text
      target.y1 = max(target.y1, row.cells[0].y1)
      target.x1 = max(target.x1, row.cells[0].x1)
      continue
    if current and len(current.rows[-1].cells) >= 2 and _fits(row, current):
      _place(row, current)
    else:
      block = Block()
      _place(row, block)
      blocks.append(block)
  for block in blocks:
    _join_split_columns(block)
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


# How statements and accounts write negative amounts, and amounts in credit or debit
PARENTHESES = re.compile(r"^\((?P<num>[^()]+)\)$")  # (3.00)
CREDIT_DEBIT = re.compile(r"^(?P<num>.+?)\s*(?P<side>CR|DR|Cr|Dr)$")  # 1,245.50 CR
TRAILING_MINUS = re.compile(r"^(?P<num>[^-].*\d)-$")  # 45.00-


def cell_value(text: str) -> tuple[object, str | None]:
  """The value to store, and its Excel number format (None: keep the default).

  Only unambiguous numbers are converted. Text that merely looks numeric stays
  text: codes with leading zeros ("082 345"), dates ("25/01/2030") and comma
  decimals ("100,00"). Negative amounts written as "(3.00)" or "45.00-", and
  amounts marked CR (in credit: positive) or DR (in debit: negative), become
  numbers that are shown the same way.
  """
  value = text.strip()
  for pattern in (PARENTHESES, CREDIT_DEBIT, TRAILING_MINUS):
    if (match := pattern.match(value)) and not match["num"].lstrip().startswith(("-", "+")):
      number, number_format = _plain_value(match["num"])
      if not isinstance(number, (int, float)) or isinstance(number, bool):
        return text, None
      shown = number_format or "0"
      if pattern is PARENTHESES:
        return -number, f"{shown};({shown})"
      if pattern is CREDIT_DEBIT:
        return (-number if match["side"].upper() == "DR" else number), f'{shown}" CR";{shown}" DR";{shown}'
      return -number, f"{shown};{shown}-"
  return _plain_value(value)


def _plain_value(text: str) -> tuple[object, str | None]:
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


def _is_table(block: Block) -> bool:
  return len(block.columns) > 1 and len(block.rows) > 1


def _signature(row: Row) -> str:
  return re.sub(r"\s+", " ", " ".join(c.text for c in row.cells)).strip().lower()


def _head_rows(blocks: list[Block]) -> set[str]:
  """The text above a page's first table, and that table's column headings."""
  tables = [n for n, block in enumerate(blocks) if _is_table(block)]
  if not tables:
    return set()
  rows = [row for block in blocks[: tables[0]] for row in block.rows] + [blocks[tables[0]].rows[0]]
  return {_signature(row) for row in rows}


def _tail_rows(blocks: list[Block]) -> list[Row]:
  """The text below a page's last table."""
  tables = [n for n, block in enumerate(blocks) if _is_table(block)]
  return [row for block in blocks[tables[-1] + 1 :] for row in block.rows] if tables else []


def _without_digits(row: Row) -> str:
  return re.sub(r"\d+", "#", _signature(row))  # "page 1 of 3" and "page 2 of 3" are alike


def _drop_rows(blocks: list[Block], drop) -> list[Block]:
  kept = []
  for block in blocks:
    rows = [row for row in block.rows if not drop(block, row)]
    if rows:
      kept.append(Block(rows=rows, columns=block.columns))
  return kept


def _line_up(block: Block, reference: Block) -> None:
  """Put a table continued from an earlier page in the earlier table's
  columns, by position: a page with no debits still has a credit column."""
  def overlap(a: list[float], b: list[float]) -> float:
    return min(a[1], b[1]) - max(a[0], b[0])

  if len(block.columns) > len(reference.columns):
    return
  mapping = []
  for column in block.columns:
    best = max(range(len(reference.columns)), key=lambda j: overlap(column, reference.columns[j]))
    if overlap(column, reference.columns[best]) <= 0:
      return
    mapping.append(best)
  if mapping != sorted(set(mapping)):
    return  # two columns in one, or out of order: keep the page's own columns
  for row in block.rows:
    for cell in row.cells:
      cell.column = mapping[cell.column]
  block.columns = list(reference.columns)


def _one_sheet_blocks(pages: list[PageLayout]) -> list[Block]:
  """Every page's blocks in order, with what each page repeats kept once: the
  letterhead and column headings from the first page, the footer (page
  numbers too) from the last."""
  found = [page_blocks(page) for page in pages]
  first = next((n for n, blocks in enumerate(found) if _head_rows(blocks)), None)
  if first is None:
    return [block for blocks in found for block in blocks]  # no tables: nothing to line up
  head = _head_rows(found[first])
  seen: dict[str, int] = {}
  for blocks in found:
    for key in {_without_digits(row) for row in _tail_rows(blocks)}:
      seen[key] = seen.get(key, 0) + 1
  footer = {key for key, count in seen.items() if count > 1}

  result: list[Block] = []
  reference: Block | None = None
  for n, blocks in enumerate(found):
    tail = {id(row) for row in _tail_rows(blocks)}

    def drop(block: Block, row: Row, n=n, tail=tail) -> bool:
      if n > first and _signature(row) in head and not (_is_table(block) and row is not block.rows[0]):
        return True
      return n < len(found) - 1 and id(row) in tail and _without_digits(row) in footer

    blocks = _drop_rows(blocks, drop)
    tables = [block for block in blocks if len(block.columns) > 1]
    if tables and reference is not None:
      _line_up(tables[0], reference)
    if tables:
      reference = tables[-1]
    result += blocks
  return result


def build_workbook(pages: list[tuple[str, PageLayout]], sheets: Sheets = Sheets.PER_PAGE) -> bytes:
  """One sheet per page (named after it), or all pages on one sheet; pages
  without text are skipped."""
  workbook = Workbook()
  workbook.remove(workbook.active)
  pages = [(name, page) for name, page in pages if page.lines]
  if sheets is Sheets.ONE:
    _write_sheet(workbook.create_sheet("All pages"), _one_sheet_blocks([page for _, page in pages]))
  else:
    used: set[str] = set()
    for name, page in pages:
      _write_sheet(workbook.create_sheet(_sheet_title(name, used)), page_blocks(page))
  workbook.properties.creator = "Filekit"
  buffer = io.BytesIO()
  workbook.save(buffer)
  return buffer.getvalue()
