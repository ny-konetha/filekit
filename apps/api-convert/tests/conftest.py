import io
import os

import pikepdf
import pytest
from fastapi.testclient import TestClient

# The protections and S3 stay off: tests talk to the app directly
for name in ("ORIGIN_SECRET", "RATE_LIMIT_TABLE", "UPLOAD_BUCKET"):
  os.environ.pop(name, None)

from app.main import app


@pytest.fixture(scope="session")
def client():
  return TestClient(app)


def make_pdf(pages: int = 1, width: int = 200, encryption=None, text: str | None = None) -> bytes:
  """A PDF with blank pages (each one point wider than the last), or one page of text."""
  pdf = pikepdf.new()
  for i in range(pages):
    pdf.add_blank_page(page_size=(width + i, 300))
  if text:
    page = pdf.pages[0]
    font = pdf.make_indirect(pikepdf.Dictionary(Type=pikepdf.Name.Font, Subtype=pikepdf.Name.Type1, BaseFont=pikepdf.Name.Helvetica))
    page.Resources = pikepdf.Dictionary(Font=pikepdf.Dictionary(F1=font))
    page.Contents = pdf.make_stream(f"BT /F1 12 Tf 20 250 Td ({text}) Tj ET".encode())
  buffer = io.BytesIO()
  pdf.save(buffer, encryption=encryption or False)
  return buffer.getvalue()


def widths(data: bytes) -> list[int]:
  with pikepdf.open(io.BytesIO(data)) as pdf:
    return [int(page.mediabox[2]) for page in pdf.pages]


def pdf_file(data: bytes, name: str = "a.pdf", field: str = "file"):
  return (field, (name, data, "application/pdf"))
