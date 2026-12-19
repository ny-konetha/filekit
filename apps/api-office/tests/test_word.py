import io
import os
import shutil
import subprocess
import sys
import zipfile

import olefile
import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from msoffcrypto.format.ooxml import OOXMLFile

from app import office_convert
from app.main import app
from tests.documents import DOCX_TYPE, field, make_docx, paragraph, relation

client = TestClient(app)
needs_office = pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice isn't installed (run the tests in the Docker image)")


def convert(data: bytes, content_type: str = DOCX_TYPE):
  return client.post("/word/to-pdf", files={"file": ("a.docx", data, content_type)})


def pdf_text(data: bytes) -> list[str]:
  pdf = pdfium.PdfDocument(data)
  return [page.get_textpage().get_text_range() for page in pdf]


@pytest.fixture(scope="module")
def doc(tmp_path_factory) -> bytes:
  """A .doc, made by LibreOffice"""
  folder = tmp_path_factory.mktemp("doc")
  (folder / "a.docx").write_bytes(make_docx(paragraph("Old format")))
  process = subprocess.Popen(
      ["soffice", f"-env:UserInstallation=file://{folder}/profile", "--headless", "--convert-to", "doc", "--outdir", folder, folder / "a.docx"],
      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True,
  )
  assert process.wait(timeout=60) == 0
  office_convert._end_helpers(process.pid)
  return (folder / "a.doc").read_bytes()


# ---------- Converting ----------

@needs_office
def test_docx_with_page_break_and_languages():
  page_break = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
  result = convert(make_docx(paragraph("Mañana สวัสดี") + page_break + paragraph("Second page")))
  assert result.status_code == 200
  assert result.headers["content-type"] == "application/pdf"
  first, second = pdf_text(result.content)
  assert "Mañana" in first and "สวัสดี" in first
  assert "Second page" in second


@needs_office
def test_doc(doc):
  result = convert(doc, "application/msword")
  assert result.status_code == 200
  assert "Old format" in pdf_text(result.content)[0]


@needs_office
def test_unknown_type_from_the_browser(doc):
  assert convert(doc, "application/octet-stream").status_code == 200


@needs_office
def test_leaves_nothing_behind(tmp_path, monkeypatch):
  monkeypatch.setattr("tempfile.tempdir", str(tmp_path))
  assert convert(make_docx(paragraph("Private"))).status_code == 200
  assert list(tmp_path.iterdir()) == []


@needs_office
def test_leaves_no_processes_behind(monkeypatch):
  assert convert(make_docx(paragraph("One"))).status_code == 200
  monkeypatch.setattr(office_convert, "TIMEOUT_SECONDS", 0.2)
  convert(make_docx(paragraph("Stopped halfway")))
  with pytest.raises(ChildProcessError):  # no children at all, not even ended ones
    os.waitpid(-1, os.WNOHANG)


@needs_office
def test_gives_up_on_documents_that_take_too_long(monkeypatch):
  monkeypatch.setattr(office_convert, "TIMEOUT_SECONDS", 0.05)
  result = convert(make_docx(paragraph("Slow")))
  assert (result.status_code, result.json()["detail"]) == (400, office_convert.TOO_COMPLEX)


# ---------- Files that can't be converted ----------

def encrypted_docx() -> bytes:
  result = io.BytesIO()
  OOXMLFile(io.BytesIO(make_docx(paragraph("Private")))).encrypt("secret", result)
  return result.getvalue()


def test_docx_with_password():
  result = convert(encrypted_docx())
  assert (result.status_code, result.json()["detail"]) == (400, office_convert.HAS_PASSWORD)


@needs_office
def test_doc_with_password(doc):
  copy = io.BytesIO(doc)
  with olefile.OleFileIO(copy, write_mode=True) as ole:
    stream = bytearray(ole.openstream("WordDocument").read())
    stream[11] |= 0x01  # the "encrypted" flag
    ole.write_stream("WordDocument", bytes(stream))
  result = convert(copy.getvalue(), "application/msword")
  assert (result.status_code, result.json()["detail"]) == (400, office_convert.HAS_PASSWORD)


@pytest.mark.parametrize("data", [
    b"PK not a zip",
    b"<html><img src='file:///etc/passwd'></html>",
    b"{\\rtf1 text}",
    b"%PDF-1.7",
    make_docx(main_type="application/vnd.oasis.opendocument.text"),
], ids=["broken zip", "web page", "rtf", "pdf", "other zip"])
def test_other_files(data):
  result = convert(data)
  assert (result.status_code, result.json()["detail"]) == (400, office_convert.NOT_WORD)


def test_wrong_type():
  assert convert(b"GIF89a", "image/gif").json()["detail"] == "Expected a Word file"


def test_zip_bomb(monkeypatch):
  monkeypatch.setattr(office_convert, "MAX_UNPACKED_BYTES", 1_000_000)
  data = make_docx(extra={"word/media/zeros.bin": bytes(2_000_000)})
  assert len(data) < 10_000
  assert convert(data).json()["detail"] == office_convert.TOO_COMPLEX


# ---------- Hostile documents ----------

@pytest.mark.parametrize("kind", ["aFChunk", "aFCh&#117;nk"], ids=["plain", "disguised"])
def test_embedded_web_pages_are_refused(kind):
  data = make_docx('<w:altChunk r:id="rId9"/>', relation(kind, "page.html"), {"word/page.html": b"<img src='file:///tmp/x.png'>"})
  result = convert(data)
  assert (result.status_code, result.json()["detail"]) == (400, office_convert.EMBEDDED_PAGES)


@pytest.mark.filterwarnings("ignore:Duplicate name")
def test_two_parts_with_one_name_are_refused():
  buffer = io.BytesIO(make_docx(paragraph("One")))
  with zipfile.ZipFile(buffer, "a") as package:
    package.writestr("word/document.xml", "<other/>")
  assert convert(buffer.getvalue()).json()["detail"] == office_convert.NOT_WORD


@needs_office
@pytest.mark.parametrize("code", ['INCLUDETEXT "{}"', 'INCLUDEPICTURE "{}"', 'LINK Word.Document.12 "{}"', 'DDEAUTO cmd "{}"'])
def test_files_on_the_server_are_not_included(tmp_path, code):
  secret = tmp_path / "secret.txt"
  secret.write_text("SECRET")
  quoted = code.format(secret.as_uri()).replace('"', "&quot;")
  result = convert(make_docx(paragraph("Visible") + field(quoted)))
  assert result.status_code == 200
  text = pdf_text(result.content)[0]
  assert "Visible" in text and "SECRET" not in text


@pytest.mark.skipif(sys.platform != "linux", reason="Lambda runs Linux")
def test_other_processes_cannot_read_the_environment():
  if os.geteuid() == 0:
    pytest.skip("root can read everything")
  result = subprocess.run(["cat", f"/proc/{os.getpid()}/environ"], capture_output=True, check=False)
  assert result.returncode != 0
