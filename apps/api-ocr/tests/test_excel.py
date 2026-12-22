import io

import pytest
from openpyxl import load_workbook
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from app.table_excel import cell_value
from tests.test_khmer import needs_model


def test_pdf_to_excel(client, report_pdf):
  response = client.post("/pdf/to-excel", files={"file": ("report.pdf", report_pdf, "application/pdf")})
  assert response.status_code == 200
  sheet = load_workbook(io.BytesIO(response.content)).active
  values = [[cell for cell in row if cell is not None] for row in sheet.iter_rows(values_only=True)]
  assert ["Item", "Qty", "Amount"] in values
  assert ["Maintenance visit", 3, 3600] in values  # real numbers, not text


def test_image_to_excel(client, report_png):
  response = client.post("/image/to-excel", files=[("files", ("report.png", report_png, "image/png"))])
  assert response.status_code == 200
  sheet = load_workbook(io.BytesIO(response.content)).active
  numbers = [cell for row in sheet.iter_rows(values_only=True) for cell in row if isinstance(cell, (int, float))]
  assert 5300 in numbers


@pytest.mark.parametrize(
    ("text", "value", "shown_as"),
    [
        ("(3.00)", -3.0, "0.00;(0.00)"),
        ("1,245.50 CR", 1245.5, '#,##0.00" CR";#,##0.00" DR";#,##0.00'),
        ("229.50 DR", -229.5, '0.00" CR";0.00" DR";0.00'),
        ("45.00-", -45.0, "0.00;0.00-"),
        ("-4.50", -4.5, "0.00"),
        ("(see note)", "(see note)", None),
        ("2024-01-15", "2024-01-15", None),
        ("CARD", "CARD", None),
    ],
)
def test_amounts_as_banks_write_them(text, value, shown_as):
  assert cell_value(text) == (value, shown_as)


STATEMENT_ROWS = [
    ("01/12/2026", ["Opening balance"], "", "", "2,450.00"),
    ("02/12/2026", ["Salary December ACME", "Trading Co Ltd"], "", "1,800.00", "4,250.00"),
    ("03/12/2026", ["Card payment Supermarket"], "45.50", "", "4,204.50"),
    ("05/12/2026", ["Transfer to savings", "account 9876"], "500.00", "", "3,704.50"),
    ("09/12/2026", ["Electricity bill"], "62.35", "", "3,642.15"),
]
MORE_ROWS = [  # page 2: credits only, so no amount sits in the debit column
    ("15/12/2026", ["Refund Online Store"], "", "25.00", "3,667.15"),
    ("20/12/2026", ["Interest"], "", "1.20", "3,668.35"),
]


def statement_pdf(pages=(STATEMENT_ROWS,), letterhead=False, headings_on_every_page=True) -> bytes:
  """A bank statement: debit, credit and balance columns, and descriptions that wrap."""
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=A4)
  for number, rows in enumerate(pages, 1):
    if letterhead:
      pdf.setFont("Helvetica-Bold", 14)
      pdf.drawString(50, 800, "Example Bank")
      pdf.setFont("Helvetica", 10)
      pdf.drawString(50, 784, "Account 0012 3456")
      pdf.drawString(50, 60, f"Page {number} of {len(pages)}")
    if number == 1 or headings_on_every_page:
      pdf.setFont("Helvetica-Bold", 10)
      # Headings left-aligned, amounts right-aligned under them
      for x, title in [(50, "Date"), (130, "Description"), (335, "Debit"), (410, "Credit"), (500, "Balance")]:
        pdf.drawString(x, 760, title)
    pdf.setFont("Helvetica", 10)
    y = 735
    for date, description, debit, credit, balance in rows:
      pdf.drawString(50, y, date)
      for n, part in enumerate(description):
        pdf.drawString(130, y - 12 * n, part)
      for right, amount in [(395, debit), (470, credit), (545, balance)]:
        if amount:
          pdf.drawRightString(right, y, amount)
      y -= 12 * len(description) + 14
    pdf.showPage()
  pdf.save()
  return buffer.getvalue()


def test_a_bank_statement_keeps_its_columns(client):
  response = client.post("/pdf/to-excel", files={"file": ("statement.pdf", statement_pdf(), "application/pdf")})
  assert response.status_code == 200
  rows = [list(row) for row in load_workbook(io.BytesIO(response.content)).active.iter_rows(values_only=True)]
  assert rows == [
      ["Date", "Description", "Debit", "Credit", "Balance"],
      ["01/12/2026", "Opening balance", None, None, 2450],
      ["02/12/2026", "Salary December ACME Trading Co Ltd", None, 1800, 4250],
      ["03/12/2026", "Card payment Supermarket", 45.5, None, 4204.5],
      ["05/12/2026", "Transfer to savings account 9876", 500, None, 3704.5],
      ["09/12/2026", "Electricity bill", 62.35, None, 3642.15],
  ]


def sheet_rows(response) -> dict[str, list[list]]:
  assert response.status_code == 200, response.text
  workbook = load_workbook(io.BytesIO(response.content))
  return {sheet.title: [list(row) for row in sheet.iter_rows(values_only=True)] for sheet in workbook}


TRANSACTIONS = [
    ["Date", "Description", "Debit", "Credit", "Balance"],
    ["01/12/2026", "Opening balance", None, None, 2450],
    ["02/12/2026", "Salary December ACME Trading Co Ltd", None, 1800, 4250],
    ["03/12/2026", "Card payment Supermarket", 45.5, None, 4204.5],
    ["05/12/2026", "Transfer to savings account 9876", 500, None, 3704.5],
    ["09/12/2026", "Electricity bill", 62.35, None, 3642.15],
    ["15/12/2026", "Refund Online Store", None, 25, 3667.15],
    ["20/12/2026", "Interest", None, 1.2, 3668.35],
]


def test_pages_get_a_sheet_each_by_default(client):
  pdf = statement_pdf(pages=(STATEMENT_ROWS, MORE_ROWS), letterhead=True)
  sheets = sheet_rows(client.post("/pdf/to-excel", files={"file": ("s.pdf", pdf, "application/pdf")}))
  assert list(sheets) == ["Page 1", "Page 2"]


@pytest.mark.parametrize("headings_on_every_page", [True, False])
def test_all_pages_on_one_sheet(client, headings_on_every_page):
  pdf = statement_pdf(
      pages=(STATEMENT_ROWS, MORE_ROWS), letterhead=True, headings_on_every_page=headings_on_every_page
  )
  sheets = sheet_rows(client.post(
      "/pdf/to-excel", files={"file": ("s.pdf", pdf, "application/pdf")}, data={"sheets": "one"}
  ))
  assert list(sheets) == ["All pages"]
  rows = [[cell for cell in row] for row in sheets["All pages"] if any(cell is not None for cell in row)]
  # The letterhead and headings once, then every transaction in the same columns
  assert rows[0][0] == "Example Bank"
  assert rows[1][0] == "Account 0012 3456"
  assert rows[2:10] == TRANSACTIONS
  # The page-number footer only once, at the end
  assert rows[10:] == [["Page 2 of 2", None, None, None, None]]


def several(client, pdfs, sheets="per-page"):
  return client.post(
      "/pdf/to-excel", files=[("files", (name, data, "application/pdf")) for name, data in pdfs], data={"sheets": sheets}
  )


def test_several_statements_in_one_workbook(client):
  december = statement_pdf(pages=(STATEMENT_ROWS,), letterhead=True)
  january = statement_pdf(pages=(MORE_ROWS,), letterhead=True)
  pdfs = [("statement-december.pdf", december), ("statement-january.pdf", january)]

  sheets = sheet_rows(several(client, pdfs))
  assert list(sheets) == ["statement-december p1", "statement-january p1"]

  [rows] = sheet_rows(several(client, pdfs, sheets="one")).values()
  rows = [row for row in rows if any(cell is not None for cell in row)]
  assert rows[2:10] == TRANSACTIONS  # one list, the letterhead and headings once


def test_several_pdfs_share_the_page_limit(client):
  twelve = [(f"s{n}.pdf", statement_pdf(pages=(MORE_ROWS,) * 4)) for n in range(3)]  # 12 pages
  response = several(client, twelve)
  assert response.status_code == 400
  assert response.json()["detail"] == "These PDFs have 12 pages in total; the maximum is 10"


def test_a_bad_pdf_among_several_is_named(client):
  response = several(client, [("good.pdf", statement_pdf()), ("broken.pdf", b"%PDF-1.4 not really")])
  assert response.status_code == 400
  assert response.json()["detail"] == "broken.pdf: Could not read the PDF file"


def test_too_many_pdfs(client):
  response = several(client, [(f"s{n}.pdf", b"%PDF") for n in range(11)])
  assert response.status_code == 400
  assert response.json()["detail"] == "Too many files; the maximum is 10"


@needs_model
def test_khmer_pdf_to_excel(client):
  from tests.test_khmer import LINES
  from tests.test_word import KHMER_CELLS, khmer_pdf

  response = client.post("/pdf/to-excel", files={"file": ("khmer.pdf", khmer_pdf(), "application/pdf")})
  [rows] = sheet_rows(response).values()
  cells = [[cell for cell in row if cell is not None] for row in rows]
  assert [LINES[0]] in cells
  assert [LINES[2]] in cells
  assert list(KHMER_CELLS[0]) in cells
  assert [KHMER_CELLS[1][0], 1800] in cells  # Khmer numerals become numbers to calculate with


def test_khmer_that_would_take_too_long(client, monkeypatch):
  from app import pdf_ocr

  monkeypatch.setattr(pdf_ocr, "READ_SECONDS", 0)
  monkeypatch.setattr(pdf_ocr.Deadline.__init__, "__defaults__", (0,))
  response = client.post("/pdf/to-excel", files={"file": ("s.pdf", statement_pdf(), "application/pdf")})
  assert response.status_code == 400
  assert response.json()["detail"] == pdf_ocr.TOO_MUCH_KHMER
