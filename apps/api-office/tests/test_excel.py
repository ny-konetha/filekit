import io
import shutil
import struct
import subprocess
import zipfile

import olefile
import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from msoffcrypto.format.ooxml import OOXMLFile
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference

from app import office_convert
from app.main import app
from app.office_convert import EXCEL
from app.sheet_layout import fit_columns, fit_columns_xls, has_password
from tests.documents import change_part, make_docx, paragraph, pdf_text

client = TestClient(app)
needs_office = pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice isn't installed (run the tests in the Docker image)")

XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def convert(data: bytes, content_type: str = XLSX_TYPE, **fields: str):
  return client.post("/excel/to-pdf", files={"file": ("a.xlsx", data, content_type)}, data=fields)


def save(workbook: Workbook) -> bytes:
  buffer = io.BytesIO()
  workbook.save(buffer)
  return buffer.getvalue()


def make_xlsx(*cells: object, columns: int = 1) -> bytes:
  """`cells` below each other in the first column, then a row with `columns` cells"""
  workbook = Workbook()
  for cell in cells:
    workbook.active.append([cell])
  workbook.active.append([f"Column {number}" for number in range(1, columns + 1)])
  return save(workbook)


@pytest.fixture(scope="module")
def xls(tmp_path_factory) -> bytes:
  """A wide .xls, made by LibreOffice"""
  folder = tmp_path_factory.mktemp("xls")
  (folder / "a.xlsx").write_bytes(make_xlsx("Old format", columns=30))
  process = subprocess.Popen(
      ["soffice", f"-env:UserInstallation=file://{folder}/profile", "--headless", "--convert-to", "xls", "--outdir", folder, folder / "a.xlsx"],
      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True,
  )
  assert process.wait(timeout=60) == 0
  office_convert._end_helpers(process.pid)
  return (folder / "a.xls").read_bytes()


# ---------- Converting ----------

@needs_office
def test_sheets_and_formulas():
  workbook = Workbook()
  workbook.active.append(["Mañana สวัสดี", 20, 22, "=B1+C1"])
  workbook.create_sheet("Second").append(["On the second sheet"])
  hidden = workbook.create_sheet("Hidden")
  hidden.append(["Not shown"])
  hidden.sheet_state = "hidden"
  result = convert(save(workbook))
  assert result.status_code == 200
  assert result.headers["content-type"] == "application/pdf"
  first, second = pdf_text(result.content)
  assert "Mañana" in first and "สวัสดี" in first and "42" in first
  assert "On the second sheet" in second


@needs_office
def test_charts_are_drawn():
  workbook = Workbook()
  sheet = workbook.active
  for row in (("Region", "Sales"), ("North", 3), ("South", 5)):
    sheet.append(row)
  chart = BarChart()
  chart.title = "Sales by region"
  chart.add_data(Reference(sheet, min_col=2, min_row=1, max_row=3), titles_from_data=True)
  sheet.add_chart(chart, "A6")
  result = convert(save(workbook))
  assert "Sales by region" in pdf_text(result.content)[0]


@needs_office
def test_wide_sheets_fit_on_the_page():
  data = make_xlsx(columns=30)
  fitted = pdfium.PdfDocument(convert(data).content)
  assert len(fitted) == 1
  assert fitted[0].get_width() > fitted[0].get_height()
  assert len(pdfium.PdfDocument(convert(data, layout="original").content)) > 1


@needs_office
def test_narrow_sheets_stay_upright():
  page = pdfium.PdfDocument(convert(make_xlsx(columns=3)).content)[0]
  assert page.get_width() < page.get_height()


@needs_office
def test_xls(xls):
  result = convert(xls, "application/vnd.ms-excel")
  assert result.status_code == 200
  pages = pdf_text(result.content)
  assert len(pages) == 1
  assert "Old format" in pages[0] and "Column 30" in pages[0]
  assert len(pdf_text(convert(xls, layout="original").content)) > 1


# ---------- Print settings ----------

SHEET = b"<?xml version='1.0'?><worksheet xmlns='x'>%s<sheetData><row><c r=\"%s1\"><v>1</v></c></row></sheetData>%s</worksheet>"
FIT = b'<pageSetUpPr fitToPage="1"/>'


def test_adds_print_settings():
  assert fit_columns(SHEET % (b"", b"B", b"")) == SHEET % (
      b"<sheetPr>" + FIT + b"</sheetPr>", b"B", b'<pageSetup orientation="portrait" fitToWidth="1" fitToHeight="0"/>')


def test_keeps_the_other_print_settings():
  before = SHEET % (b'<sheetPr codeName="a"/>', b"Z", b'<pageMargins left="1"/><pageSetup paperSize="9" scale="80" orientation="portrait"/><drawing/>')
  assert fit_columns(before) == SHEET % (
      b'<sheetPr codeName="a">' + FIT + b"</sheetPr>", b"Z",
      b'<pageMargins left="1"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><drawing/>')


@pytest.mark.parametrize("xml", [
    SHEET % (b"<sheetPr><tabColor/>" + FIT + b"</sheetPr>", b"Z", b'<pageSetup fitToHeight="1"/>'),
    "<worksheet/>".encode("utf-16"),
], ids=["the author's own", "not UTF-8"])
def test_leaves_sheets_alone(xml):
  assert fit_columns(xml) == xml


def test_column_widths_decide_the_orientation():
  wide = b'<cols><col min="1" max="2" width="60"/></cols>'
  hidden = b'<cols><col min="1" max="30" width="60" hidden="1"/></cols>'
  assert b"landscape" in fit_columns(SHEET % (wide, b"B", b""))
  assert b"portrait" in fit_columns(SHEET % (hidden, b"Z", b""))


def test_prefixed_sheets():
  result = fit_columns(b'<x:worksheet xmlns:x="x"><x:sheetData><x:row/></x:sheetData></x:worksheet>')
  assert b'<x:sheetPr><x:pageSetUpPr fitToPage="1"/></x:sheetPr>' in result
  assert b'</x:sheetData><x:pageSetup orientation="portrait"' in result


def record(kind: int, *values: int) -> bytes:
  return struct.pack(f"<HH{len(values)}H", kind, 2 * len(values), *values)


def test_damaged_xls_records():
  for stream in (b"", b"\x09\x08\xff\xff", record(0x0809, 0x0600, 0x0010) + record(0x000A) * 3):
    assert fit_columns_xls(stream) == stream


# ---------- Files that can't be converted ----------

def test_xlsx_with_password():
  encrypted = io.BytesIO()
  OOXMLFile(io.BytesIO(make_xlsx("Private"))).encrypt("secret", encrypted)
  result = convert(encrypted.getvalue())
  assert (result.status_code, result.json()["detail"]) == (400, EXCEL.has_password)


def test_xls_password_is_found():
  begin, password, end = record(0x0809, 0x0600, 0x0005), record(0x002F, 1), record(0x000A)
  assert has_password(begin + password + end)
  assert not has_password(begin + end + password)


@pytest.mark.parametrize("data", [b"PK not a zip", b"a,b,c", make_docx(paragraph("Word"))], ids=["broken zip", "csv", "docx"])
def test_other_files(data):
  result = convert(data)
  assert (result.status_code, result.json()["detail"]) == (400, EXCEL.not_valid)


def test_wrong_type():
  assert convert(b"GIF89a", "image/gif").json()["detail"] == "Expected an Excel file"


def test_wrong_layout():
  assert convert(make_xlsx("a"), layout="other").status_code == 422


# ---------- Hostile documents ----------

@needs_office
@pytest.mark.parametrize("formula", [
    "=WEBSERVICE(\"{}\")",
    "=_xlfn.WEBSERVICE(\"{}\")",
    "=INDIRECT(\"'{}'#$secret.A1\")",
    "=INDIRECT(\"'{}'#$Sheet1.A1\")",
    "='{}'#$secret.A1",
    "=DDE(\"soffice\",\"{}\",\"secret.A1\")",
])
def test_formulas_cannot_read_files(tmp_path, formula):
  secret = tmp_path / "secret.csv"
  secret.write_text("SECRET,SECRET")
  result = convert(make_xlsx("Visible", formula.format(secret.as_uri())))
  assert result.status_code == 200
  text = pdf_text(result.content)[0]
  assert "Visible" in text and "SECRET" not in text


def test_macros_and_embedded_files_are_left_out():
  kinds = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  data = change_part(make_xlsx("Visible"), "xl/_rels/workbook.xml.rels", lambda xml: xml.replace("</Relationships>", "".join(
      f'<Relationship Id="rId9{number}" Type="{kind}" Target="passwd"/>'
      for number, kind in enumerate((f"{kinds}/oleObject", "http://schemas.microsoft.com/office/2006/relationships/vbaProject"))
  ) + "</Relationships>"))
  with zipfile.ZipFile(io.BytesIO(office_convert._checked_package(data, EXCEL))) as package:
    assert "passwd" not in package.read("xl/_rels/workbook.xml.rels").decode()


@needs_office
def test_embedded_files_in_xls_are_emptied(xls, monkeypatch):
  # LibreOffice's own .xls has no embedded files: take another storage for one
  with olefile.OleFileIO(io.BytesIO(xls)) as ole:
    name = next(path[0] for path in ole.listdir() if path[0] != "Workbook" and ole.get_size(path))
  monkeypatch.setattr(office_convert, "EMBEDDED_STORAGES", (name.lower(),))
  with olefile.OleFileIO(io.BytesIO(office_convert._checked_ole(xls, EXCEL))) as ole:
    assert not any(ole.openstream(name).read())
