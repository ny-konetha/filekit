"""Word, PowerPoint and Excel documents, and OpenDocument, RTF, Pages and Numbers ones,
to PDF with LibreOffice.

The documents come from anyone, and an office file can ask for other files or
web addresses to be put in it, run macros, and so on. So:

- Only real Word, PowerPoint, Excel, OpenDocument, RTF, Pages and Numbers files are opened,
  each with its own import filter: a web page or other format renamed to .doc never
  reaches LibreOffice.
- Word files with web pages embedded in them ("altChunk") are refused: LibreOffice
  would load pictures from this server's disk into those.
- Other files embedded in a document are left out: their preview pictures are shown.
- profile.xcu turns off links, macros and network access, also for formulas.
- LibreOffice runs without this process's environment (it has the AWS keys), in a
  new folder that is deleted afterwards.
"""

import contextlib
import ctypes
import io
import logging
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import zipfile
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree

import olefile

from app import sheet_layout

logger = logging.getLogger(__name__)

# For checking and converting. CloudFront gives up on a request after 60 seconds
TIMEOUT_SECONDS = 50
# What a .docx, .pptx or .xlsx may unpack to: a small file can hide a huge one
MAX_UNPACKED_BYTES = 400 * 1024 * 1024
MAX_PARTS = 10_000

PROFILE = Path(__file__).with_name("profile.xcu")
# Charts count as active content. The newer formats (.docx, .pptx, .xlsx) and .xls need
# it on for them; what else it would allow is taken out by _without_embedded_files and
# _checked_ole. In .doc and .ppt charts have preview pictures, so it stays off.
ACTIVE_CONTENT_OFF = '"DisableActiveContent" oor:op="fuse"><value>true<'
ACTIVE_CONTENT_ON = ACTIVE_CONTENT_OFF.replace("true", "false")

EMBEDDED_PAGE = "afchunk"
# What relations to embedded files, controls and macros end with
EMBEDDED = {EMBEDDED_PAGE, "oleobject", "package", "control", "activexcontrolbinary", "vbaproject"}
# The same in .xls files: what their storages' names start with
EMBEDDED_STORAGES = ("mbd", "lnk", "ctls", "_vba_project_cur")
EMPTY_PART = "filekit/empty.bin"
# LibreOffice only reads relations whose tags have no prefix
ElementTree.register_namespace("", "http://schemas.openxmlformats.org/package/2006/relationships")

EMBEDDED_PAGES = (
    "This Word file has web pages embedded in it, which can't be converted. "
    "Open it in Word, save it again as .docx, and try again."
)
TOO_COMPLEX = "This document is too complex to convert. Try splitting it into smaller files."


class OfficeConvertError(Exception):
  """The document can't be converted; the message is for the visitor."""


class ConverterMissing(Exception):
  """LibreOffice isn't installed here (only the Docker image has it)."""


PR_SET_DUMPABLE = 4
PR_SET_CHILD_SUBREAPER = 36

if sys.platform == "linux":
  _prctl = ctypes.CDLL(None).prctl
  # Stop other processes of this user, so LibreOffice, reading /proc/<pid>/environ of this one
  _prctl(PR_SET_DUMPABLE, 0, 0, 0, 0)
  # LibreOffice leaves helpers behind: they come to this process, for _end_helpers
  _prctl(PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0)


# ---------- Formats ----------

@dataclass(frozen=True)
class Format:
  not_valid: str
  has_password: str
  # The newer format, a ZIP file
  main_types: frozenset[str]
  extension: str
  import_filter: str
  # The older one, an OLE file: the stream it must have (one of these), and whether that
  # says "encrypted"
  old_extension: str
  old_import_filter: str
  old_streams: tuple[str, ...]
  old_encrypted: Callable[[bytes], bool]
  export_filter: str
  old_charts_are_active: bool = False


OPENXML = "application/vnd.openxmlformats-officedocument"

WORD = Format(
    not_valid="Could not read this Word file. Is it a valid .docx or .doc file?",
    has_password="This Word file is password-protected. Remove the password in Word and try again.",
    main_types=frozenset({f"{OPENXML}.wordprocessingml.document.main+xml"}),
    extension="docx",
    import_filter="MS Word 2007 XML",
    old_extension="doc",
    old_import_filter="MS Word 97",
    old_streams=("WordDocument",),
    old_encrypted=lambda stream: bool(int.from_bytes(stream[10:12], "little") & 0x0100),
    export_filter="writer_pdf_Export",
)
POWERPOINT = Format(
    not_valid="Could not read this PowerPoint file. Is it a valid .pptx or .ppt file?",
    has_password="This PowerPoint file is password-protected. Remove the password in PowerPoint and try again.",
    main_types=frozenset({
        f"{OPENXML}.presentationml.presentation.main+xml",
        f"{OPENXML}.presentationml.slideshow.main+xml",  # .ppsx, which opens as a slide show
    }),
    extension="pptx",
    import_filter="Impress MS PowerPoint 2007 XML",
    old_extension="ppt",
    old_import_filter="MS PowerPoint 97",
    old_streams=("Current User",),
    old_encrypted=lambda stream: stream[12:16] == bytes.fromhex("dfc4d1f3"),
    export_filter="impress_pdf_Export",
)
EXCEL = Format(
    not_valid="Could not read this Excel file. Is it a valid .xlsx or .xls file?",
    has_password="This Excel file is password-protected. Remove the password in Excel and try again.",
    main_types=frozenset({
        f"{OPENXML}.spreadsheetml.sheet.main+xml",
        "application/vnd.ms-excel.sheet.macroEnabled.main+xml",  # .xlsm; its macros are left out
    }),
    extension="xlsx",
    import_filter="Calc MS Excel 2007 XML",
    old_extension="xls",
    old_import_filter="MS Excel 97",
    old_streams=("Workbook", "Book"),
    old_encrypted=sheet_layout.has_password,
    # Tags for screen readers would make the PDF of a long list 40 times as big
    export_filter='calc_pdf_Export:{"UseTaggedPDF":{"type":"boolean","value":"false"}}',
    old_charts_are_active=True,
)
WORKSHEET_TYPE = f"{OPENXML}.spreadsheetml.worksheet+xml"


@dataclass(frozen=True)
class Document:
  """OpenDocument, RTF, Pages or Numbers: one format each, with nothing to take out."""
  extension: str
  import_filter: str
  export_filter: str


ODT = Document("odt", "writer8", WORD.export_filter)
ODS = Document("ods", "calc8", EXCEL.export_filter)
ODP = Document("odp", "impress8", POWERPOINT.export_filter)
RTF = Document("rtf", "Rich Text Format", WORD.export_filter)
PAGES = Document("pages", "Apple Pages", WORD.export_filter)
NUMBERS = Document("numbers", "Apple Numbers", EXCEL.export_filter)

# An OpenDocument file says what it is in its first part, "mimetype" (templates too)
OPENDOCUMENT = "application/vnd.oasis.opendocument"
OPENDOCUMENT_KINDS = {
    f"{OPENDOCUMENT}.text": ODT, f"{OPENDOCUMENT}.text-template": ODT,
    f"{OPENDOCUMENT}.spreadsheet": ODS, f"{OPENDOCUMENT}.spreadsheet-template": ODS,
    f"{OPENDOCUMENT}.presentation": ODP, f"{OPENDOCUMENT}.presentation-template": ODP,
}

DOCUMENT_NOT_VALID = (
    "Could not read this document. Is it a valid OpenDocument (.odt, .ods, .odp), RTF, Pages or Numbers file?"
)
DOCUMENT_HAS_PASSWORD = "This document is password-protected. Remove the password and try again."
KEYNOTE = (
    "Keynote presentations can't be converted yet. Open it in Keynote or at icloud.com, "
    "and export it as PowerPoint or PDF."
)


# ---------- What was uploaded ----------

def _part_names(package: zipfile.ZipFile, not_valid: str) -> list[str]:
  """The names of a ZIP file's parts, in lower case, if it isn't too big to open."""
  parts = package.infolist()
  names = [part.filename.lower().lstrip("/") for part in parts]
  if len(parts) > MAX_PARTS or sum(part.file_size for part in parts) > MAX_UNPACKED_BYTES:
    raise OfficeConvertError(TOO_COMPLEX)
  # Two parts with one name: what's checked here may not be what LibreOffice opens
  if len(set(names)) != len(names) or EMPTY_PART in names:
    raise OfficeConvertError(not_valid)
  return names


def _checked_package(data: bytes, kind: Format, fit_columns: bool = False) -> bytes:
  """A .docx, .pptx or .xlsx that is safe to open: checked, and without its embedded files."""
  try:
    with zipfile.ZipFile(io.BytesIO(data)) as package:
      parts = package.infolist()
      names = _part_names(package, kind.not_valid)

      types = ElementTree.fromstring(package.read("[Content_Types].xml"))
      if not any(element.get("ContentType") in kind.main_types for element in types):
        raise OfficeConvertError(kind.not_valid)

      sheets = {
          element.get("PartName", "").lower().lstrip("/")
          for element in types if element.get("ContentType") == WORKSHEET_TYPE
      } if fit_columns else set()

      changed: dict[str, bytes] = {}
      for part, name in zip(parts, names, strict=True):
        if name.endswith(".rels"):
          without = _without_embedded_files(package.read(part), kind)
          if without is not None:
            changed[part.filename] = without
        elif name in sheets:
          changed[part.filename] = sheet_layout.fit_columns(package.read(part))
      return _replace_parts(package, changed) if changed else data
  except OfficeConvertError:
    raise
  except Exception as exc:  # damaged files fail in many ways
    raise OfficeConvertError(kind.not_valid) from exc


def _without_embedded_files(relations: bytes, kind: Format) -> bytes | None:
  """One part's relations with those to embedded files emptied, or None if it has none."""
  root = ElementTree.fromstring(relations)
  embedded = []
  for relation in root:
    ending = relation.get("Type", "").strip().lower().rsplit("/", 1)[-1]
    if ending == EMBEDDED_PAGE and kind is WORD:
      raise OfficeConvertError(EMBEDDED_PAGES)
    if ending in EMBEDDED:
      embedded.append(relation)
  if not embedded:
    return None
  # Word documents don't open when a relation is missing, so these lead to an empty part
  for relation in embedded:
    relation.set("Target", f"/{EMPTY_PART}")
    relation.attrib.pop("TargetMode", None)
  return ElementTree.tostring(root, encoding="UTF-8", xml_declaration=True)


def _replace_parts(package: zipfile.ZipFile, changed: dict[str, bytes]) -> bytes:
  result = io.BytesIO()
  with zipfile.ZipFile(result, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as copy:
    for part in package.infolist():
      content = changed.get(part.filename)
      copy.writestr(part.filename, package.read(part) if content is None else content)
    copy.writestr(EMPTY_PART, b"")
  return result.getvalue()


def _checked_ole(data: bytes, kind: Format, fit_columns: bool = False) -> bytes:
  """A .doc, .ppt or .xls that is safe to open. Newer files with a password are stored in
  the same kind of container."""
  copy = io.BytesIO(data)
  try:
    with olefile.OleFileIO(copy, write_mode=True) as ole:
      if ole.exists("EncryptedPackage"):
        raise OfficeConvertError(kind.has_password)
      name = next((name for name in kind.old_streams if ole.exists(name)), None)
      if not name:
        raise OfficeConvertError(kind.not_valid)
      stream = ole.openstream(name).read()
      if kind.old_encrypted(stream):
        raise OfficeConvertError(kind.has_password)
      if kind is EXCEL:
        for path in ole.listdir():
          size = ole.get_size(path)
          if size and path[0].lower().startswith(EMBEDDED_STORAGES):
            ole.write_stream(path, bytes(size))
        if fit_columns:
          ole.write_stream(name, sheet_layout.fit_columns_xls(stream))
  except OfficeConvertError:
    raise
  except Exception as exc:
    raise OfficeConvertError(kind.not_valid) from exc
  return copy.getvalue()


def _document_kind(data: bytes, filename: str) -> Document:
  """What an uploaded OpenDocument, RTF, Pages or Numbers file is, from its contents."""
  if data.startswith(b"{\\rtf"):
    return RTF
  if not data.startswith(b"PK"):
    raise OfficeConvertError(DOCUMENT_NOT_VALID)
  extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
  try:
    with zipfile.ZipFile(io.BytesIO(data)) as package:
      names = _part_names(package, DOCUMENT_NOT_VALID)
      if "mimetype" in names:
        kind = OPENDOCUMENT_KINDS.get(package.read("mimetype").decode("ascii", "replace").strip())
        if not kind:
          raise OfficeConvertError(DOCUMENT_NOT_VALID)
        if b"encryption-data" in package.read("META-INF/manifest.xml"):
          raise OfficeConvertError(DOCUMENT_HAS_PASSWORD)
        return kind
  except OfficeConvertError:
    raise
  except Exception as exc:
    raise OfficeConvertError(DOCUMENT_NOT_VALID) from exc

  # Pages, Numbers and Keynote since 2013: Index/*.iwa, or all of it in Index.zip.
  # Before: index.xml (Pages, Numbers) or index.apxl (Keynote)
  if not any(name.startswith("index/") or name in ("index.zip", "index.xml", "index.xml.gz") for name in names):
    if "index.apxl" in names or "index.apxl.gz" in names:
      raise OfficeConvertError(KEYNOTE)
    raise OfficeConvertError(DOCUMENT_NOT_VALID)
  if extension == "key" or any(name.startswith(("index/slide", "index/templateslide")) for name in names):
    raise OfficeConvertError(KEYNOTE)
  if extension in ("pages", "numbers"):
    return PAGES if extension == "pages" else NUMBERS
  return NUMBERS if any(name.startswith("index/tables/") for name in names) else PAGES


# ---------- Converting ----------

def to_pdf(data: bytes, kind: Format, fit_columns: bool = False) -> bytes:
  """`fit_columns` makes the columns of each Excel sheet fit on the page."""
  deadline = time.monotonic() + TIMEOUT_SECONDS
  if data.startswith(b"PK"):
    data, old = _checked_package(data, kind, fit_columns), False
  elif data.startswith(olefile.MAGIC):
    data, old = _checked_ole(data, kind, fit_columns), True
  else:
    raise OfficeConvertError(kind.not_valid)
  return _convert(
      data,
      extension=kind.old_extension if old else kind.extension,
      import_filter=kind.old_import_filter if old else kind.import_filter,
      export_filter=kind.export_filter,
      active_content=not old or kind.old_charts_are_active,
      not_valid=kind.not_valid,
      deadline=deadline,
  )


def document_to_pdf(data: bytes, filename: str) -> bytes:
  """An OpenDocument, RTF, Pages or Numbers file to PDF. `filename` tells Pages from
  Numbers when the contents don't."""
  deadline = time.monotonic() + TIMEOUT_SECONDS
  kind = _document_kind(data, filename)
  # Off for all of these: their charts come with pictures of themselves
  return _convert(
      data,
      extension=kind.extension,
      import_filter=kind.import_filter,
      export_filter=kind.export_filter,
      active_content=False,
      not_valid=DOCUMENT_NOT_VALID,
      deadline=deadline,
  )


def _end_helpers(group: int) -> None:
  """End what a finished LibreOffice started. Even ended processes pile up until their
  parent collects them, and Lambda reuses this process for hours."""
  with contextlib.suppress(ProcessLookupError, PermissionError):
    os.killpg(group, signal.SIGKILL)
  with contextlib.suppress(ChildProcessError):
    while True:
      os.waitpid(-group, 0)


def _convert(
    data: bytes,
    *,
    extension: str,
    import_filter: str,
    export_filter: str,
    active_content: bool,
    not_valid: str,
    deadline: float,
) -> bytes:
  soffice = shutil.which("soffice")
  if not soffice:
    raise ConverterMissing("LibreOffice isn't installed here. Run this service from its Docker image.")

  # Lambda can only write in /tmp, which is where temporary folders go
  with tempfile.TemporaryDirectory(prefix="office-", ignore_cleanup_errors=True) as folder:
    work = Path(folder)
    settings = work / "profile" / "user"
    settings.mkdir(parents=True)
    profile = PROFILE.read_text(encoding="utf-8")
    if active_content:
      profile = profile.replace(ACTIVE_CONTENT_OFF, ACTIVE_CONTENT_ON)
    (settings / "registrymodifications.xcu").write_text(profile, encoding="utf-8")
    source = work / f"document.{extension}"
    source.write_bytes(data)

    process = subprocess.Popen(
        [
            soffice,
            f"-env:UserInstallation={(work / 'profile').as_uri()}",
            "--headless", "--norestore", "--nolockcheck",
            f"--infilter={import_filter}",
            "--convert-to", f"pdf:{export_filter}",
            "--outdir", str(work),
            str(source),
        ],
        cwd=work,
        env={"HOME": folder, "TMPDIR": folder, "PATH": os.defpath, "LANG": "C.UTF-8"},
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    try:
      output, _ = process.communicate(timeout=max(deadline - time.monotonic(), 0))
    except subprocess.TimeoutExpired:
      os.killpg(process.pid, signal.SIGKILL)
      process.wait()
      raise OfficeConvertError(TOO_COMPLEX) from None
    finally:
      _end_helpers(process.pid)

    result = work / "document.pdf"
    if process.returncode != 0 or not result.exists() or not result.stat().st_size:
      # LibreOffice's own words, which don't include the document's
      logger.warning("LibreOffice failed (%s): %s", process.returncode, output[-500:].decode(errors="replace"))
      raise OfficeConvertError(not_valid)
    return result.read_bytes()
