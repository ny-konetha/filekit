def test_image_extract_text(client, report_png):
  response = client.post("/image/extract-text", files={"file": ("report.png", report_png, "image/png")})
  assert response.status_code == 200
  body = response.json()
  assert body["has_text"]
  assert "Quarterly Service Report" in body["text"]
  assert all(0 <= line["confidence"] <= 1 for line in body["lines"])


def test_pdf_extract_text_reads_scans(client, scanned_pdf):
  response = client.post("/pdf/extract-text", files={"file": ("scan.pdf", scanned_pdf, "application/pdf")})
  assert response.status_code == 200
  assert "maintenance work" in response.json()["text"]


def test_wrong_file_type(client):
  response = client.post("/image/extract-text", files={"file": ("a.pdf", b"%PDF", "application/pdf")})
  assert response.status_code == 400
