import io
import shutil
import subprocess
import zipfile

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import office_convert
from app.main import app
from app.office_convert import DOCUMENT_HAS_PASSWORD, DOCUMENT_NOT_VALID, KEYNOTE, NUMBERS, PAGES
from tests.documents import (
  make_docx,
  make_odf,
  make_pptx,
  odf_cells,
  odf_slide,
  odf_text,
  odf_text_box,
  paragraph,
  pdf_text,
  red_pixels,
)

client = TestClient(app)
needs_office = pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice isn't installed (run the tests in the Docker image)")
ODT = "application/vnd.oasis.opendocument.text"


def convert(data: bytes, name: str = "a.odt", content_type: str = ODT):
  return client.post("/document/to-pdf", files={"file": (name, data, content_type)})


def apple(*names: str) -> bytes:
  """A ZIP file shaped like a Pages, Numbers or Keynote file (not one they'd open)"""
  buffer = io.BytesIO()
  with zipfile.ZipFile(buffer, "w") as file:
    for name in names:
      file.writestr(name, b"\x00" * 16)
  return buffer.getvalue()


def made_by_libreoffice(folder, name: str, data: bytes, to: str) -> bytes:
  """`data` saved by LibreOffice as `to` (odt, ods, odp or rtf)"""
  (folder / name).write_bytes(data)
  process = subprocess.Popen(
      ["soffice", f"-env:UserInstallation=file://{folder}/profile", "--headless", "--convert-to", to, "--outdir", folder, folder / name],
      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True,
  )
  assert process.wait(timeout=60) == 0
  office_convert._end_helpers(process.pid)
  return (folder / f"{name.rsplit('.', 1)[0]}.{to}").read_bytes()


# ---------- Converting ----------

@needs_office
def test_odt_by_hand():
  result = convert(make_odf("text", odf_text("Mañana สวัสดี", "Second line")))
  assert result.status_code == 200
  assert result.headers["content-type"] == "application/pdf"
  text = pdf_text(result.content)[0]
  assert "Mañana" in text and "สวัสดี" in text and "Second line" in text


@needs_office
def test_ods_by_hand():
  result = convert(make_odf("spreadsheet", odf_cells("Visible", "=2+3")), "a.ods", "application/vnd.oasis.opendocument.spreadsheet")
  assert result.status_code == 200
  text = pdf_text(result.content)[0]
  assert "Visible" in text and "5" in text


@needs_office
def test_odp_by_hand():
  slides = odf_slide(odf_text_box("First slide")) + odf_slide(odf_text_box("Second slide"))
  result = convert(make_odf("presentation", slides), "a.odp", "application/vnd.oasis.opendocument.presentation")
  assert result.status_code == 200
  first, second = pdf_text(result.content)
  assert "First slide" in first and "Second slide" in second


@needs_office
@pytest.mark.parametrize(("name", "data", "to"), [
    ("a.docx", make_docx(paragraph("Saved by LibreOffice")), "odt"),
    ("a.pptx", make_pptx("Saved by LibreOffice"), "odp"),
    ("a.docx", make_docx(paragraph("Saved by LibreOffice")), "rtf"),
])
def test_files_saved_by_libreoffice(tmp_path, name, data, to):
  saved = made_by_libreoffice(tmp_path, name, data, to)
  # Without the extension and the type: what it is comes from its contents
  result = convert(saved, "document", "application/octet-stream")
  assert result.status_code == 200
  assert "Saved by LibreOffice" in pdf_text(result.content)[0]


@needs_office
def test_rtf_by_hand():
  result = convert(rb"{\rtf1\ansi Plain {\b bold} text\par Caf\'e9\par}", "a.rtf", "application/rtf")
  assert result.status_code == 200
  text = pdf_text(result.content)[0]
  assert "Plain bold text" in text and "Café" in text


@needs_office
def test_broken_pages_file():
  result = convert(apple("Index/Document.iwa", "Index/Metadata.iwa"), "a.pages", "application/octet-stream")
  assert result.status_code == 400
  assert result.json()["detail"] == DOCUMENT_NOT_VALID


# ---------- What it is ----------

@pytest.mark.parametrize(("names", "filename", "kind"), [
    (("Index/Document.iwa",), "a.pages", PAGES),
    (("Index/Document.iwa",), "a.numbers", NUMBERS),
    (("Index/Document.iwa", "Index/Tables/DataList.iwa"), "document", NUMBERS),
    (("Index/Document.iwa",), "document", PAGES),
    (("Index.zip",), "Letter.PAGES", PAGES),
    (("index.xml",), "Budget.numbers", NUMBERS),
])
def test_pages_and_numbers(names, filename, kind):
  assert office_convert._document_kind(apple(*names), filename) is kind


@pytest.mark.parametrize(("names", "filename"), [
    (("Index/Document.iwa",), "Slides.key"),
    (("Index/Document.iwa", "Index/Slide.iwa"), "document"),
    (("Index/Document.iwa", "Index/TemplateSlide-1.iwa"), "a.pages"),
    (("index.apxl",), "document"),
])
def test_keynote_is_refused(names, filename):
  result = convert(apple(*names), filename, "application/vnd.apple.keynote")
  assert result.status_code == 400
  assert result.json()["detail"] == KEYNOTE


def test_opendocument_with_password():
  encrypted = '<manifest:file-entry manifest:full-path="x"><manifest:encryption-data/></manifest:file-entry>'
  assert convert(make_odf("text", odf_text("x"), manifest=encrypted)).json()["detail"] == DOCUMENT_HAS_PASSWORD


@pytest.mark.parametrize("data", [
    make_docx(paragraph("A Word file")),
    make_odf("text", "").replace(b"opendocument.text", b"opendocument.graphics", 1),
    b"%PDF-1.7 not a document",
    b"<html><img src='file:///etc/passwd'></html>",
    b"PK\x03\x04 broken",
], ids=["docx", "other-opendocument", "pdf", "html", "broken-zip"])
def test_other_files(data):
  result = convert(data, "a.odt", "application/octet-stream")
  assert result.status_code == 400
  assert result.json()["detail"] == DOCUMENT_NOT_VALID


def test_wrong_type():
  assert convert(b"x", "a.png", "image/png").json()["detail"] == "Expected an OpenDocument, RTF, Pages or Numbers file"


def test_zip_bomb(monkeypatch):
  monkeypatch.setattr(office_convert, "MAX_UNPACKED_BYTES", 1_000_000)
  data = make_odf("text", odf_text("x"), extra={"Pictures/zeros.bin": "\x00" * 2_000_000})
  assert len(data) < 10_000
  assert convert(data).json()["detail"] == office_convert.TOO_COMPLEX


# ---------- Hostile documents ----------

@pytest.fixture
def secret(tmp_path):
  (tmp_path / "secret.txt").write_text("SECRET")
  (tmp_path / "secret.csv").write_text("SECRET,SECRET")
  Image.new("RGB", (64, 64), (255, 0, 0)).save(tmp_path / "secret.png")
  return tmp_path


def assert_hidden(result):
  assert result.status_code == 200
  text = pdf_text(result.content)[0]
  assert "Visible" in text and "SECRET" not in text


def linked_picture(uri: str) -> str:
  return (
      '<draw:frame svg:x="2cm" svg:y="2cm" svg:width="8cm" svg:height="8cm">'
      f'<draw:image xlink:href="{uri}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>'
  )


@needs_office
def test_odt_linked_section(secret):
  section = (
      '<text:section text:name="Linked">'
      f'<text:section-source xlink:href="{(secret / "secret.txt").as_uri()}" text:filter-name="Text"/>'
      "<text:p>cached</text:p></text:section>"
  )
  assert_hidden(convert(make_odf("text", odf_text("Visible") + section)))


@needs_office
def test_odt_dde_link(secret):
  body = (
      '<text:dde-connection-decls><text:dde-connection-decl office:name="Linked" office:dde-application="soffice" '
      f'office:dde-topic="{(secret / "secret.txt").as_uri()}" office:dde-item="" office:automatic-update="true"/>'
      '</text:dde-connection-decls><text:p>Visible <text:dde-connection text:connection-name="Linked">cached</text:dde-connection></text:p>'
  )
  assert_hidden(convert(make_odf("text", body)))


@needs_office
@pytest.mark.parametrize("kind", ["text", "presentation"])
def test_linked_pictures(secret, kind):
  picture = linked_picture((secret / "secret.png").as_uri())
  if kind == "text":
    body = odf_text("Visible") + picture.replace("<draw:frame ", '<text:p><draw:frame text:anchor-type="as-char" ') + "</text:p>"
  else:
    body = odf_slide(odf_text_box("Visible") + picture)
  result = convert(make_odf(kind, body), f"a.od{kind[0]}", "application/octet-stream")
  assert result.status_code == 200
  assert "Visible" in pdf_text(result.content)[0]
  assert red_pixels(result.content) == 0


@needs_office
@pytest.mark.parametrize("formula", [
    '=WEBSERVICE("{}")',
    "=['{}'#$secret.A1]",
    '=DDE("soffice";"{}";"secret.A1")',
], ids=["webservice", "external-reference", "dde"])
def test_ods_formulas_cannot_read_files(secret, formula):
  cell = formula.format((secret / "secret.csv").as_uri()).replace('"', "&quot;")
  assert_hidden(convert(make_odf("spreadsheet", odf_cells("Visible", cell)), "a.ods", "application/octet-stream"))


@needs_office
def test_ods_linked_sheet(secret):
  linked = (
      '<table:table table:name="Linked"><table:table-source xlink:type="simple" '
      f'xlink:href="{(secret / "secret.csv").as_uri()}" table:filter-name="Text - txt - csv (StarCalc)" '
      'table:filter-options="44,34,76" table:mode="copy-all"/>'
      '<table:table-row><table:table-cell office:value-type="string"><text:p>cached</text:p></table:table-cell></table:table-row></table:table>'
  )
  assert_hidden(convert(make_odf("spreadsheet", odf_cells("Visible") + linked), "a.ods", "application/octet-stream"))


@needs_office
@pytest.mark.parametrize("code", ['INCLUDETEXT "{}"', 'INCLUDEPICTURE "{}" \\\\d'])
def test_rtf_fields(secret, code):
  target = (secret / ("secret.txt" if "TEXT" in code else "secret.png")).as_uri()
  rtf = r"{\rtf1\ansi Visible\par {\field{\*\fldinst " + code.format(target) + r"}{\fldrslt cached}}\par}"
  result = convert(rtf.encode(), "a.rtf", "application/rtf")
  assert_hidden(result)
  assert red_pixels(result.content) == 0
