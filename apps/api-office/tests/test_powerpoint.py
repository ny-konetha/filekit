import io
import shutil
import subprocess

import olefile
import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from msoffcrypto.format.ooxml import OOXMLFile
from PIL import Image

from app import office_convert
from app.main import app
from app.office_convert import POWERPOINT
from tests.documents import (
  RELATIONS,
  change_part,
  make_docx,
  make_pptx,
  paragraph,
  pdf_text,
)

client = TestClient(app)
needs_office = pytest.mark.skipif(not shutil.which("soffice"), reason="LibreOffice isn't installed (run the tests in the Docker image)")

PPTX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
PPSX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.slideshow"
SLIDE = "ppt/slides/slide1.xml"
SLIDE_RELATIONS = "ppt/slides/_rels/slide1.xml.rels"


def convert(data: bytes, content_type: str = PPTX_TYPE):
  return client.post("/powerpoint/to-pdf", files={"file": ("a.pptx", data, content_type)})


@pytest.fixture(scope="module")
def ppt(tmp_path_factory) -> bytes:
  """A .ppt, made by LibreOffice"""
  folder = tmp_path_factory.mktemp("ppt")
  (folder / "a.pptx").write_bytes(make_pptx("Old format"))
  process = subprocess.Popen(
      ["soffice", f"-env:UserInstallation=file://{folder}/profile", "--headless", "--convert-to", "ppt", "--outdir", folder, folder / "a.pptx"],
      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True,
  )
  assert process.wait(timeout=60) == 0
  office_convert._end_helpers(process.pid)
  return (folder / "a.ppt").read_bytes()


# ---------- Converting ----------

@needs_office
def test_one_page_per_slide():
  result = convert(make_pptx("Mañana สวัสดี", "Second slide"))
  assert result.status_code == 200
  assert result.headers["content-type"] == "application/pdf"
  first, second = pdf_text(result.content)
  assert "Mañana" in first and "สวัสดี" in first
  assert "Second slide" in second


@needs_office
def test_charts_are_drawn():
  result = convert(make_pptx(chart=True))
  assert result.status_code == 200
  assert "Northern region" in pdf_text(result.content)[0]


@needs_office
def test_hidden_slides_and_notes_stay_out():
  result = convert(make_pptx("Visible", hidden="Hidden slide", notes="Private note"))
  pages = pdf_text(result.content)
  assert len(pages) == 1
  assert "Visible" in pages[0] and "Private" not in pages[0]


@needs_office
def test_slide_show():
  data = change_part(make_pptx("Show"), "[Content_Types].xml", lambda xml: xml.replace(PPTX_TYPE, PPSX_TYPE))
  result = convert(data, PPSX_TYPE)
  assert result.status_code == 200
  assert "Show" in pdf_text(result.content)[0]


@needs_office
def test_ppt(ppt):
  result = convert(ppt, "application/vnd.ms-powerpoint")
  assert result.status_code == 200
  assert "Old format" in pdf_text(result.content)[0]


# ---------- Files that can't be converted ----------

def test_pptx_with_password():
  encrypted = io.BytesIO()
  OOXMLFile(io.BytesIO(make_pptx("Private"))).encrypt("secret", encrypted)
  result = convert(encrypted.getvalue())
  assert (result.status_code, result.json()["detail"]) == (400, POWERPOINT.has_password)


@needs_office
def test_ppt_with_password(ppt):
  copy = io.BytesIO(ppt)
  with olefile.OleFileIO(copy, write_mode=True) as ole:
    stream = bytearray(ole.openstream("Current User").read())
    stream[12:16] = bytes.fromhex("dfc4d1f3")  # "encrypted", in place of 5fc091e3
    ole.write_stream("Current User", bytes(stream))
  result = convert(copy.getvalue())
  assert (result.status_code, result.json()["detail"]) == (400, POWERPOINT.has_password)


@pytest.mark.parametrize("data", [b"PK not a zip", b"<html></html>", make_docx(paragraph("Word"))], ids=["broken zip", "web page", "docx"])
def test_other_files(data):
  result = convert(data)
  assert (result.status_code, result.json()["detail"]) == (400, POWERPOINT.not_valid)


def test_wrong_type():
  assert convert(b"GIF89a", "image/gif").json()["detail"] == "Expected a PowerPoint file"


# ---------- Hostile documents ----------

@needs_office
@pytest.mark.parametrize("kind", ["package", "oleObject"])
def test_embedded_files_are_left_out(kind):
  frame = (
      '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="90" name="o"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>'
      '<p:xfrm><a:off x="1000000" y="2000000"/><a:ext cx="6000000" cy="4000000"/></p:xfrm><a:graphic>'
      '<a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole">'
      f'<p:oleObj xmlns:r="{RELATIONS}" name="o" r:id="rId90" imgW="6000000" imgH="4000000" progId="Word.Document.12"><p:embed/></p:oleObj>'
      "</a:graphicData></a:graphic></p:graphicFrame></p:spTree>"
  )
  data = change_part(make_pptx("Visible"), SLIDE, lambda xml: xml.replace("</p:spTree>", frame))
  data = change_part(data, SLIDE_RELATIONS, lambda xml: xml.replace(
      "</Relationships>", f'<Relationship Id="rId90" Type="{RELATIONS}/{kind}" Target="file:///etc/passwd" TargetMode="External"/></Relationships>'))
  assert b"passwd" not in office_convert._checked_package(data, POWERPOINT)
  result = convert(data)
  assert result.status_code == 200
  assert "Visible" in pdf_text(result.content)[0]


@needs_office
def test_pictures_on_the_server_are_not_included(tmp_path):
  Image.new("RGB", (64, 64), (255, 0, 0)).save(tmp_path / "secret.png")
  background = (
      f'<p:bg><p:bgPr><a:blipFill xmlns:r="{RELATIONS}"><a:blip r:link="rId90"/><a:stretch><a:fillRect/></a:stretch>'
      "</a:blipFill><a:effectLst/></p:bgPr></p:bg><p:spTree>"
  )
  data = change_part(make_pptx("Visible"), SLIDE, lambda xml: xml.replace("<p:spTree>", background, 1))
  data = change_part(data, SLIDE_RELATIONS, lambda xml: xml.replace(
      "</Relationships>", f'<Relationship Id="rId90" Type="{RELATIONS}/image" Target="{(tmp_path / "secret.png").as_uri()}" TargetMode="External"/></Relationships>'))
  result = convert(data)
  assert result.status_code == 200
  page = pdfium.PdfDocument(result.content)[0].render().to_pil().convert("RGB")
  assert page.getpixel((page.width // 2, page.height // 2)) != (255, 0, 0)
