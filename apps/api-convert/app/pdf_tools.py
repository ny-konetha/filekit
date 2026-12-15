"""Merge and split PDFs without re-rendering: pages are copied as they are,
so text stays selectable and quality is unchanged."""

import io
import re
import zipfile
from dataclasses import dataclass
from enum import StrEnum

from pypdf import PdfReader, PdfWriter
from pypdf.errors import PdfReadError

import filekit_common

MAX_MERGE_FILES = 20
# Under 4 MB, unless large results can go through S3 (filekit_common.storage)
MAX_RESULT_BYTES = filekit_common.MAX_RESULT_BYTES

ZIP_TYPE = "application/zip"
PDF_TYPE = "application/pdf"


class PdfToolError(ValueError):
  """The request can't be done; the message is shown to the user."""


class SplitMode(StrEnum):
  EACH = "each"  # every page becomes its own PDF
  RANGES = "ranges"  # every range ("1-3", "5") becomes its own PDF
  EXTRACT = "extract"  # the pages in the ranges go into one new PDF


@dataclass
class SplitResult:
  data: bytes
  media_type: str


def _read(data: bytes, name: str) -> PdfReader:
  try:
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted and not reader.decrypt(""):
      raise PdfToolError(f"'{name}' is password-protected. Remove the password and try again.")
    if not reader.pages:
      raise PdfToolError(f"'{name}' has no pages")
  except PdfToolError:
    raise
  except Exception as exc:  # pypdf raises several types for damaged files
    raise PdfToolError(f"Could not read '{name}'. Is it a valid PDF?") from exc
  return reader


def _write(writer: PdfWriter) -> bytes:
  buffer = io.BytesIO()
  writer.write(buffer)
  return buffer.getvalue()


def _check_size(data: bytes, hint: str) -> bytes:
  if len(data) > MAX_RESULT_BYTES:
    size = len(data) / 1024 / 1024
    raise PdfToolError(f"The result is too large to download ({size:.1f} MB). {hint}")
  return data


def merge_pdfs(files: list[tuple[str, bytes]]) -> bytes:
  """Join the PDFs in the given order. Bookmarks are kept."""
  if len(files) < 2:
    raise PdfToolError("Add at least two PDFs to merge")
  if len(files) > MAX_MERGE_FILES:
    raise PdfToolError(f"Too many files; the maximum is {MAX_MERGE_FILES}")

  writer = PdfWriter()
  for name, data in files:
    try:
      writer.append(_read(data, name))
    except PdfToolError:
      raise
    except (PdfReadError, ValueError, KeyError) as exc:
      raise PdfToolError(f"Could not merge '{name}'") from exc
  return _check_size(_write(writer), "Try merging fewer files at a time.")


RANGE = re.compile(r"^(\d+)\s*(?:-\s*(\d*))?$")


def parse_ranges(text: str, page_count: int) -> list[tuple[int, int]]:
  """'1-3, 5, 8-' → [(1, 3), (5, 5), (8, page_count)], 1-based and inclusive."""
  ranges = []
  for part in re.split(r"[,;]", text):
    part = part.strip()
    if not part:
      continue
    match = RANGE.match(part.replace("–", "-"))
    if not match:
      raise PdfToolError(f"'{part}' is not a page range. Use page numbers like 1-3, 5, 8-")
    start = int(match[1])
    end = start if match[2] is None else (int(match[2]) if match[2] else page_count)
    if start < 1 or end < start:
      raise PdfToolError(f"'{part}' is not a valid range")
    if end > page_count:
      raise PdfToolError(
          f"'{part}' is out of range: the PDF has {page_count} {'page' if page_count == 1 else 'pages'}"
      )
    ranges.append((start, end))
  if not ranges:
    raise PdfToolError("Enter the pages to use, e.g. 1-3, 5")
  return ranges


def _pages_pdf(reader: PdfReader, pages: list[int]) -> bytes:
  writer = PdfWriter()
  for number in pages:
    writer.add_page(reader.pages[number - 1])
  return _write(writer)


def _range_label(start: int, end: int, digits: int) -> str:
  if start == end:
    return f"page-{start:0{digits}d}"
  return f"pages-{start:0{digits}d}-{end:0{digits}d}"


def split_pdf(data: bytes, name: str, mode: SplitMode, ranges_text: str = "") -> SplitResult:
  """Split by page or by range into a ZIP of PDFs, or extract pages into one PDF."""
  reader = _read(data, name)
  count = len(reader.pages)
  stem = re.sub(r"\.pdf$", "", name, flags=re.IGNORECASE) or "document"

  if mode is SplitMode.EACH:
    if count < 2:
      raise PdfToolError("This PDF has only one page, so there is nothing to split")
    ranges = [(n, n) for n in range(1, count + 1)]
  else:
    ranges = parse_ranges(ranges_text, count)

  if mode is SplitMode.EXTRACT:
    pages = [n for start, end in ranges for n in range(start, end + 1)]
    pdf = _pages_pdf(reader, pages)
    return SplitResult(_check_size(pdf, "Try extracting fewer pages."), PDF_TYPE)

  digits = len(str(count))
  buffer = io.BytesIO()
  with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
    used: set[str] = set()
    for start, end in ranges:
      entry = f"{stem}-{_range_label(start, end, digits)}.pdf"
      n = 2
      while entry in used:  # the same range given twice
        entry, n = f"{stem}-{_range_label(start, end, digits)}-{n}.pdf", n + 1
      used.add(entry)
      archive.writestr(entry, _pages_pdf(reader, list(range(start, end + 1))))
  return SplitResult(_check_size(buffer.getvalue(), "Try splitting fewer pages at a time."), ZIP_TYPE)
