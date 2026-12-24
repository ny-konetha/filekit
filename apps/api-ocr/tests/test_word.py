import io

import pikepdf
from docx import Document

from app.word_docx import DOCX_TYPE
from tests.conftest import PARAGRAPH
from tests.test_khmer import needs_model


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


# ---------- Khmer ----------

KHMER_CELLS = [("កាលបរិច្ឆេទ", "ចំនួនទឹកប្រាក់"), ("ប្រាក់ខែ", "១,៨០០")]


def khmer_pdf() -> bytes:
  """Khmer lines and a table, drawn like most PDFs draw Khmer: shaped letters
  whose stored text is wrong."""
  from reportlab.pdfgen import canvas

  from app.khmer import draw_khmer
  from app.pdf_fonts import font_runs, run_width
  from tests.test_khmer import LINES

  def write(pdf, line, x, y, size):
    text = pdf.beginText()
    for font, chunk in font_runs(line):
      if font.startswith("Battambang"):
        x += draw_khmer(text, chunk, font, size, x, y)
      else:
        text.setTextOrigin(x, y)
        text.setFont(font, size)
        text.textOut(chunk)
        x += run_width(chunk, font, size)
    pdf.drawText(text)

  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=(595, 842))
  for number, line in enumerate(LINES):
    write(pdf, line, 50, 780 - 34 * number, 16 if number == 0 else 13)
  for row, cells in enumerate(KHMER_CELLS):
    top = 600 - 30 * row
    for column, cell in enumerate(cells):
      pdf.rect(50 + 150 * column, top - 30, 150, 30)
      write(pdf, cell, 56 + 150 * column, top - 20, 12)
  pdf.save()
  return buffer.getvalue()


@needs_model
def test_khmer_pdf_to_word(client):
  import pdfplumber

  from tests.test_khmer import LINES

  pdf = khmer_pdf()
  with pdfplumber.open(io.BytesIO(pdf)) as document:
    assert LINES[1] not in document.pages[0].extract_text()  # the stored text is wrong...
  response = to_word(client, pdf, "khmer.pdf")
  assert response.status_code == 200, response.text
  document = Document(io.BytesIO(response.content))
  text = text_of(document)
  for line in LINES:
    assert line in text  # ...and the Word document has the right one
  [table] = document.tables
  assert [[cell.text for cell in row.cells] for row in table.rows] == [list(cells) for cells in KHMER_CELLS]

  # Word draws Khmer with the complex-script font and size
  run = document.paragraphs[0].runs[0]
  fonts = run._element.rPr.rFonts
  assert fonts.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}cs") == "Battambang"
  size = run._element.rPr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}szCs")
  assert size.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val") == "32"


def test_too_much_khmer(client, monkeypatch):
  from app import pdf_word

  monkeypatch.setattr(pdf_word, "MAX_KHMER_LETTERS", 10)
  response = to_word(client, khmer_pdf(), "khmer.pdf")
  assert response.status_code == 400
  assert response.json()["detail"] == pdf_word.TOO_MUCH_KHMER


def test_letters_a_pdf_cannot_name_are_dropped():
  from app.layout_pdf import PageLayout, TextLine, Word
  from app.pdf_word import drop_unreadable

  words = [Word("Total", 0, 10), Word("\x00\x00", 12, 20), Word("5\x00.00", 22, 30)]
  layout = PageLayout(width=100, height=100, regions=[], rules=[], lines=[
      TextLine("", [(0, 0), (30, 0), (30, 10), (0, 10)], (0, 0, 0), 10, 0, words=words),
      TextLine("", [(0, 20), (30, 20), (30, 30), (0, 30)], (0, 0, 0), 10, 0, words=[Word("\x00", 0, 5)]),
  ])
  drop_unreadable(layout)
  assert [line.text for line in layout.lines] == ["Total 5.00"]


def test_khmer_font_names():
  from app.pdf_word import font_family

  assert font_family("ABCDEF+KhmerOSsiemreap") == "Khmer OS Siemreap"
  assert font_family("KhmerOSMuolLight") == "Khmer OS Muol Light"
  assert font_family("Khmer OS Battambang,Bold") == "Khmer OS Battambang"
  assert font_family("Arial-BoldMT") == "Arial"


@needs_model
def test_scanned_khmer_pdf_to_word(client):
  from PIL import Image

  from tests.test_khmer import LINES, picture

  scan = io.BytesIO()
  Image.open(io.BytesIO(picture(*LINES[:2]))).convert("RGB").save(scan, "PDF", resolution=144)
  response = to_word(client, scan.getvalue(), "scan.pdf")
  assert response.status_code == 200, response.text
  text = text_of(Document(io.BytesIO(response.content)))
  assert LINES[0] in text
  assert LINES[1] in text


def browser_table_pdf() -> bytes:
  """A table as Chrome and Edge print it: the borders are thin filled shapes, not lines."""
  from reportlab.pdfgen import canvas

  rows = [("Date", "Description", "Amount"), ("01/12/2026", "Salary December", "1,800.00"), ("03/12/2026", "Shopping supermarket", "45.50")]
  edges = [34, 92, 220, 275]  # as tight as Chrome: cells only a few points apart
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=(595, 842))

  def bar(x0, y0, x1, y1):
    # With one corner cut at an angle where it meets the next border, as Chrome
    # draws them: not a plain rectangle, so PDF readers list it as a curve
    path = pdf.beginPath()
    path.moveTo(x0, y0)
    path.lineTo(x1, y0)
    path.lineTo(x1, y1 + 0.75 if y1 - y0 > x1 - x0 else y1)
    path.lineTo(x0, y1)
    path.close()
    pdf.drawPath(path, stroke=0, fill=1)

  for number, cells in enumerate(rows):
    top = 800 - 21 * number
    bar(edges[0], top - 0.75, edges[-1], top)  # border above the row
    for x in edges:
      bar(x - 0.75, top - 21, x, top)  # cell sides
    pdf.setFont("Helvetica", 10)
    for x, text in zip(edges, cells):
      pdf.drawString(x + 4, top - 14, text)
  bar(edges[0], 800 - 21 * len(rows) - 0.75, edges[-1], 800 - 21 * len(rows))
  pdf.save()
  return buffer.getvalue()


def test_table_printed_from_a_browser(client):
  response = to_word(client, browser_table_pdf(), "receipt.pdf")
  assert response.status_code == 200
  [table] = Document(io.BytesIO(response.content)).tables
  assert [[cell.text for cell in row.cells] for row in table.rows] == [
      ["Date", "Description", "Amount"],
      ["01/12/2026", "Salary December", "1,800.00"],
      ["03/12/2026", "Shopping supermarket", "45.50"],
  ]
