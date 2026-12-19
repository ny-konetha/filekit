"""Word documents to PDF with LibreOffice.

The documents come from anyone, and an office file can ask for other files or
web addresses to be put in it, run macros, and so on. So:

- Only real .docx and .doc files are opened, each with its own import filter: a
  web page or other format renamed to .doc never reaches LibreOffice.
- Word files with web pages embedded in them ("altChunk") are refused: LibreOffice
  would load pictures from this server's disk into those.
- profile.xcu turns off links, macros and network access.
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
import zipfile
from pathlib import Path
from xml.etree import ElementTree

import olefile

logger = logging.getLogger(__name__)

# CloudFront gives up on a request after 60 seconds
TIMEOUT_SECONDS = 50
# What a .docx may unpack to: a small file can hide a huge one
MAX_UNPACKED_BYTES = 400 * 1024 * 1024
MAX_PARTS = 10_000

PROFILE = Path(__file__).with_name("profile.xcu")
DOCX_MAIN_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"

NOT_WORD = "Could not read this Word file. Is it a valid .docx or .doc file?"
HAS_PASSWORD = "This Word file is password-protected. Remove the password in Word and try again."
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


# ---------- What was uploaded ----------

def _check_docx(data: bytes) -> None:
  try:
    with zipfile.ZipFile(io.BytesIO(data)) as package:
      parts = package.infolist()
      names = [part.filename.lower().lstrip("/") for part in parts]
      if len(parts) > MAX_PARTS or sum(part.file_size for part in parts) > MAX_UNPACKED_BYTES:
        raise OfficeConvertError(TOO_COMPLEX)
      # Two parts with one name: what's checked here may not be what LibreOffice opens
      if len(set(names)) != len(names):
        raise OfficeConvertError(NOT_WORD)

      types = ElementTree.fromstring(package.read("[Content_Types].xml"))
      if not any(element.get("ContentType") == DOCX_MAIN_TYPE for element in types):
        raise OfficeConvertError(NOT_WORD)

      for part, name in zip(parts, names, strict=True):
        if name.endswith(".rels"):
          for relation in ElementTree.fromstring(package.read(part)):
            if relation.get("Type", "").strip().lower().endswith("/afchunk"):
              raise OfficeConvertError(EMBEDDED_PAGES)
  except OfficeConvertError:
    raise
  except Exception as exc:  # damaged files fail in many ways
    raise OfficeConvertError(NOT_WORD) from exc


def _check_ole(data: bytes) -> None:
  """A .doc, or a .docx with a password (which is stored in the same kind of container)."""
  try:
    with olefile.OleFileIO(io.BytesIO(data)) as ole:
      if ole.exists("EncryptedPackage"):
        raise OfficeConvertError(HAS_PASSWORD)
      if not ole.exists("WordDocument"):
        raise OfficeConvertError(NOT_WORD)
      header = ole.openstream("WordDocument").read(12)
  except OfficeConvertError:
    raise
  except Exception as exc:
    raise OfficeConvertError(NOT_WORD) from exc
  encrypted = 0x0100  # in the flags at byte 10
  if int.from_bytes(header[10:12], "little") & encrypted:
    raise OfficeConvertError(HAS_PASSWORD)


# ---------- Converting ----------

def word_to_pdf(data: bytes) -> bytes:
  if data.startswith(b"PK"):
    _check_docx(data)
    return _convert(data, "docx", "MS Word 2007 XML")
  if data.startswith(olefile.MAGIC):
    _check_ole(data)
    return _convert(data, "doc", "MS Word 97")
  raise OfficeConvertError(NOT_WORD)


def _end_helpers(group: int) -> None:
  """End what a finished LibreOffice started. Even ended processes pile up until their
  parent collects them, and Lambda reuses this process for hours."""
  with contextlib.suppress(ProcessLookupError, PermissionError):
    os.killpg(group, signal.SIGKILL)
  with contextlib.suppress(ChildProcessError):
    while True:
      os.waitpid(-group, 0)


def _convert(data: bytes, extension: str, import_filter: str) -> bytes:
  soffice = shutil.which("soffice")
  if not soffice:
    raise ConverterMissing("LibreOffice isn't installed here. Run this service from its Docker image.")

  # Lambda can only write in /tmp, which is where temporary folders go
  with tempfile.TemporaryDirectory(prefix="office-", ignore_cleanup_errors=True) as folder:
    work = Path(folder)
    settings = work / "profile" / "user"
    settings.mkdir(parents=True)
    shutil.copyfile(PROFILE, settings / "registrymodifications.xcu")
    source = work / f"document.{extension}"
    source.write_bytes(data)

    process = subprocess.Popen(
        [
            soffice,
            f"-env:UserInstallation={(work / 'profile').as_uri()}",
            "--headless", "--norestore", "--nolockcheck",
            f"--infilter={import_filter}",
            "--convert-to", "pdf:writer_pdf_Export",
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
      output, _ = process.communicate(timeout=TIMEOUT_SECONDS)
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
      raise OfficeConvertError(NOT_WORD)
    return result.read_bytes()
