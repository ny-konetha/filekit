"""Print settings that fit all columns of a sheet on the page, as Excel's "Fit All
Columns on One Page" does. Without them, wide sheets are cut up over many pages.

In .xlsx files the sheet's XML is changed as text: it can be very long, and parsing and writing it
again would rename the prefixes that other parts of it refer to."""

import re
import struct
from collections.abc import Iterator
from dataclasses import dataclass, field

DEFAULT_WIDTH = 8.43  # of a column, in characters
PORTRAIT_WIDTH = 95  # what fits across a portrait page without getting smaller

_ROOT = re.compile(rb"<((?:\w+:)?)worksheet\b[^>]*>")
_COLUMN = re.compile(rb"<(?:\w+:)?col\s([^>]*)>")
_CELL = re.compile(rb"<(?:\w+:)?c\s(?:[^>]*\s)?r=\"([A-Z]{1,3})\d+\"[^>/]*>")


def fit_columns(xml: bytes) -> bytes:
  root = _ROOT.search(xml)
  if not root:  # not UTF-8, or not a sheet
    return xml
  prefix = root[1].decode()

  properties = re.search(rf"<{prefix}sheetPr\b[^>]*?(/>|>.*?</{prefix}sheetPr>)".encode(), xml, re.DOTALL)
  if properties and re.search(rb"\sfitToPage=\"(1|true)\"", properties[0]):
    return xml  # the author has already chosen how it fits

  # How it is printed: at the end of the sheet, so done first
  setup = re.search(rf"<{prefix}pageSetup\b([^>]*?)/?>(</{prefix}pageSetup>)?".encode(), xml)
  kept = re.sub(rb"\s(scale|fitToWidth|fitToHeight|orientation)=\"[^\"]*\"", b"", setup[1]) if setup else b""
  chosen = re.search(rb"\sorientation=\"landscape\"", setup[1]) if setup else None
  orientation = b"landscape" if chosen or _width(xml) > PORTRAIT_WIDTH else b"portrait"
  new_setup = f"<{prefix}pageSetup".encode() + kept + b' orientation="' + orientation + b'" fitToWidth="1" fitToHeight="0"/>'
  if setup:
    xml = xml[:setup.start()] + new_setup + xml[setup.end():]
  else:
    margins = re.search(rf"<{prefix}pageMargins\b[^>]*/>".encode(), xml)
    end = margins.end() if margins else _end_of_data(xml, prefix)
    xml = xml[:end] + new_setup + xml[end:]

  fit = f'<{prefix}pageSetUpPr fitToPage="1"/>'.encode()
  if not properties:
    return xml[:root.end()] + f"<{prefix}sheetPr>".encode() + fit + f"</{prefix}sheetPr>".encode() + xml[root.end():]
  inside = re.sub(rf"<{prefix}pageSetUpPr\b[^>]*/>".encode(), b"", properties[0])
  if inside.endswith(b"/>"):
    inside = inside[:-2] + f"></{prefix}sheetPr>".encode()
  closing = f"</{prefix}sheetPr>".encode()
  inside = inside[:-len(closing)] + fit + closing
  return xml[:properties.start()] + inside + xml[properties.end():]


def _end_of_data(xml: bytes, prefix: str) -> int:
  for tag in ("sheetData", "worksheet"):
    closing = f"</{prefix}{tag}>".encode()
    at = xml.rfind(closing)
    if at >= 0:
      return at + len(closing) if tag == "sheetData" else at
  empty = re.search(rf"<{prefix}sheetData\s*/>".encode(), xml)
  return empty.end() if empty else len(xml)


def _width(xml: bytes) -> float:
  """How wide the columns with something in them are together, in characters."""
  names = {match[1] for match in _CELL.finditer(xml)}
  last = max((_number(name) for name in names), default=0)
  widths: dict[int, float] = {}
  for match in _COLUMN.finditer(xml[:xml.find(b"sheetData")]):
    values = dict(re.findall(rb"(\w+)=\"([^\"]*)\"", match[1]))
    try:
      first, end = int(values[b"min"]), min(int(values[b"max"]), last)
      width = 0.0 if values.get(b"hidden") in (b"1", b"true") else float(values.get(b"width", DEFAULT_WIDTH))
    except (KeyError, ValueError):
      continue
    widths.update(dict.fromkeys(range(first, end + 1), width))
  return sum(widths.get(column, DEFAULT_WIDTH) for column in range(1, last + 1))


def _number(column: bytes) -> int:
  number = 0
  for letter in column:
    number = number * 26 + letter - 64
  return number


# ---------- .xls ----------
# A list of records: type (2 bytes), length (2), content. The settings are changed in
# place, so the file keeps its size.

BOF, EOF, FILE_PASSWORD = 0x0809, 0x000A, 0x002F
SHEET_OPTIONS, PAGE_SETUP, COLUMN_INFO, DIMENSIONS = 0x0081, 0x00A1, 0x007D, 0x0200
WORKSHEET = 0x0010
EXCEL_97 = 0x0600


def _records(stream: bytes | bytearray) -> Iterator[tuple[int, int, int]]:
  """The type, start and length of each record's content."""
  at = 0
  while at + 4 <= len(stream):
    kind, length = struct.unpack_from("<HH", stream, at)
    if at + 4 + length > len(stream):
      return
    yield kind, at + 4, length
    at += 4 + length


def has_password(stream: bytes) -> bool:
  for kind, _, _ in _records(stream):
    if kind == FILE_PASSWORD:
      return True
    if kind == EOF:  # of the workbook's own part; the sheets come after it
      break
  return False


def fit_columns_xls(stream: bytes) -> bytes:
  if has_password(stream):  # what follows can't be read
    return stream
  result = bytearray(stream)
  depth = 0
  sheet = _XlsSheet()
  for kind, at, length in _records(stream):
    if kind == BOF and length >= 4:
      depth += 1
      if depth == 1:
        version, part = struct.unpack_from("<HH", stream, at)
        sheet = _XlsSheet(is_worksheet=part == WORKSHEET, excel_97=version == EXCEL_97)
    elif kind == EOF:
      depth -= 1
      if depth == 0:
        sheet.fit(result)
    elif depth == 1:  # deeper ones belong to charts
      if kind == SHEET_OPTIONS and length >= 2:
        sheet.options = at
      elif kind == PAGE_SETUP and length >= 12:
        sheet.setup = at
      elif kind == COLUMN_INFO and length >= 10:
        first, last, width, _, flags = struct.unpack_from("<5H", stream, at)
        sheet.columns.append((first, last, 0.0 if flags & 1 else width / 256))
      elif kind == DIMENSIONS and length >= (12 if sheet.excel_97 else 8):
        sheet.column_count = struct.unpack_from("<H", stream, at + (10 if sheet.excel_97 else 6))[0]
  return bytes(result)


@dataclass
class _XlsSheet:
  is_worksheet: bool = False
  excel_97: bool = True
  options: int = 0  # where these records are; 0: none
  setup: int = 0
  column_count: int = 0
  columns: list[tuple[int, int, float]] = field(default_factory=list)

  def fit(self, stream: bytearray) -> None:
    fit_to_page = 0x0100
    if not self.is_worksheet or not self.options or not self.setup:
      return
    options, = struct.unpack_from("<H", stream, self.options)
    if options & fit_to_page:
      return
    struct.pack_into("<H", stream, self.options, options | fit_to_page)

    widths = [DEFAULT_WIDTH] * min(self.column_count, 256)
    for first, last, width in self.columns:
      for column in range(first, min(last + 1, len(widths))):
        widths[column] = width
    portrait, not_set, no_orientation = 0x0002, 0x0004, 0x0040
    paper, _, first_page, _, _, flags = struct.unpack_from("<6H", stream, self.setup)
    landscape = not flags & (portrait | not_set | no_orientation)
    if flags & not_set:
      paper = 1  # US Letter, as in .xlsx files that don't say
    flags &= ~(portrait | not_set | no_orientation)
    if not landscape and sum(widths) <= PORTRAIT_WIDTH:
      flags |= portrait
    struct.pack_into("<6H", stream, self.setup, paper, 100, first_page, 1, 0, flags)
