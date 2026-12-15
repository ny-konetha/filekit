import io

from openpyxl import load_workbook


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
