import io
import os

import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

# The protections and S3 stay off: tests talk to the app directly
for name in ("ORIGIN_SECRET", "RATE_LIMIT_TABLE", "UPLOAD_BUCKET"):
  os.environ.pop(name, None)

from app.main import app

PARAGRAPH = (
    "This report covers the maintenance work completed during the last quarter. All scheduled visits were carried "
    "out on time, and two additional emergency call-outs were handled within the agreed response window. The "
    "equipment is in good working order, with only minor wear found on the main pump seals."
)
TABLE = [["Item", "Qty", "Amount"], ["Maintenance visit", "3", "3,600.00"], ["Emergency call-out", "2", "1,700.00"], ["Total", "", "5,300.00"]]


def wrap(text: str, font: str, size: float, width: float) -> list[str]:
  """Word-wrap like a word processor: as many words per line as fit."""
  lines = [""]
  for word in text.split():
    candidate = f"{lines[-1]} {word}".strip()
    if stringWidth(candidate, font, size) <= width or not lines[-1]:
      lines[-1] = candidate
    else:
      lines.append(word)
  return lines


@pytest.fixture(scope="session")
def client():
  return TestClient(app)


@pytest.fixture(scope="session")
def report_pdf() -> bytes:
  """A one-page text PDF: a blue bold title, a paragraph and a ruled table."""
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=A4)
  pdf.setFillColor(colors.HexColor("#1f3a93"))
  pdf.setFont("Helvetica-Bold", 22)
  pdf.drawString(60, 780, "Quarterly Service Report")
  pdf.setFillColor(colors.black)
  pdf.setFont("Helvetica", 11)
  for i, line in enumerate(wrap(PARAGRAPH, "Helvetica", 11, 400)):
    pdf.drawString(60, 740 - i * 15, line)
  x = [60, 260, 340, 460]
  top, row_height = 660, 22
  for r, row in enumerate(TABLE):
    y = top - r * row_height
    pdf.setFont("Helvetica-Bold" if r in (0, len(TABLE) - 1) else "Helvetica", 11)
    for c, text in enumerate(row):
      pdf.drawString(x[c] + 5, y - 15, text)
  pdf.setLineWidth(0.7)
  for r in range(len(TABLE) + 1):
    pdf.line(x[0], top - r * row_height, x[-1], top - r * row_height)
  for edge in x:
    pdf.line(edge, top, edge, top - len(TABLE) * row_height)
  pdf.showPage()
  pdf.save()
  return buffer.getvalue()


def render_png(pdf: bytes, dpi: int = 150) -> bytes:
  page = pdfium.PdfDocument(pdf)[0]
  buffer = io.BytesIO()
  page.render(scale=dpi / 72).to_pil().convert("RGB").save(buffer, "PNG")
  return buffer.getvalue()


@pytest.fixture(scope="session")
def report_png(report_pdf) -> bytes:
  return render_png(report_pdf)


@pytest.fixture(scope="session")
def scanned_pdf(report_png) -> bytes:
  """The report as a scan: one image, no text layer."""
  from PIL import Image
  buffer = io.BytesIO()
  Image.open(io.BytesIO(report_png)).save(buffer, "PDF", resolution=150)
  return buffer.getvalue()
