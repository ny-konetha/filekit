import io

import pytest
from openpyxl import load_workbook
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from app.table_excel import cell_value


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


def statement_pdf() -> bytes:
  """A bank statement: debit, credit and balance columns, and descriptions that wrap."""
  rows = [
      ("01/12/2026", ["Opening balance"], "", "", "2,450.00"),
      ("02/12/2026", ["Salary December ACME", "Trading Co Ltd"], "", "1,800.00", "4,250.00"),
      ("03/12/2026", ["Card payment Supermarket"], "45.50", "", "4,204.50"),
      ("05/12/2026", ["Transfer to savings", "account 9876"], "500.00", "", "3,704.50"),
      ("09/12/2026", ["Electricity bill"], "62.35", "", "3,642.15"),
  ]
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=A4)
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
