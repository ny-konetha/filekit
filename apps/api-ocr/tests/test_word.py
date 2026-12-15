import io

import pikepdf
from docx import Document

from app.word_docx import DOCX_TYPE
from tests.conftest import PARAGRAPH


def to_word(client, data, name="report.pdf"):
  return client.post("/pdf/to-word", files={"file": (name, data, "application/pdf")})


def text_of(document) -> str:
  return "\n".join(p.text for p in document.paragraphs)


def test_digital_pdf_to_word(client, report_pdf):
  response = to_word(client, report_pdf)
  assert response.status_code == 200
  assert response.headers["content-type"] == DOCX_TYPE
  document = Document(io.BytesIO(response.content))

  title = document.paragraphs[0]
  assert title.text == "Quarterly Service Report"
  assert title.runs[0].bold
  assert title.runs[0].font.size.pt == 22
  assert str(title.runs[0].font.color.rgb) == "1F3A93"
  # The wrapped lines become one paragraph again
  assert document.paragraphs[1].text == PARAGRAPH

  [table] = document.tables
  assert [cell.text for cell in table.rows[0].cells] == ["Item", "Qty", "Amount"]
  assert [cell.text for cell in table.rows[-1].cells] == ["Total", "", "5,300.00"]
  assert table.style.name == "Table Grid"


def test_scanned_pdf_to_word(client, scanned_pdf):
  response = to_word(client, scanned_pdf, "scan.pdf")
  assert response.status_code == 200
  document = Document(io.BytesIO(response.content))
  assert "Quarterly Service Report" in text_of(document)
  assert document.tables


def test_image_to_word(client, report_png):
  response = client.post("/image/to-word", files=[("files", ("a.png", report_png, "image/png"))] * 2)
  assert response.status_code == 200
  document = Document(io.BytesIO(response.content))
  assert len(document.sections) == 2  # one page per image


def test_password_protected_pdf(client, report_pdf):
  buffer = io.BytesIO()
  with pikepdf.open(io.BytesIO(report_pdf)) as pdf:
    pdf.save(buffer, encryption=pikepdf.Encryption(user="pw", owner="pw"))
  response = to_word(client, buffer.getvalue())
  assert response.status_code == 400
  assert "Unlock PDF" in response.json()["detail"]


def test_broken_pdf(client):
  assert to_word(client, b"%PDF-1.4 junk").status_code == 400
