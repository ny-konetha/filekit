import io

import img2pdf
import numpy as np
import pikepdf
import pytest
from PIL import Image

from tests.conftest import make_pdf, pdf_file


@pytest.fixture(scope="module")
def photo_pdf() -> bytes:
  """A PDF holding one large, high-quality JPEG: plenty to compress."""
  y, x = np.mgrid[0:2400, 0:2400]
  pixels = np.stack([(x / 10) % 255, (y / 10) % 255, ((x + y) / 20) % 255], axis=-1).astype(np.uint8)
  jpeg = io.BytesIO()
  Image.fromarray(pixels).save(jpeg, "JPEG", quality=98)
  return img2pdf.convert(jpeg.getvalue())


@pytest.mark.parametrize("level", ["recommended", "strong"])
def test_compress_shrinks_images(client, photo_pdf, level):
  response = client.post("/pdf/compress", files=[pdf_file(photo_pdf)], data={"level": level})
  assert response.status_code == 200
  assert len(response.content) < len(photo_pdf) / 2
  assert len(pikepdf.open(io.BytesIO(response.content)).pages) == 1


def test_lossless_never_grows(client):
  data = make_pdf(3)
  response = client.post("/pdf/compress", files=[pdf_file(data)], data={"level": "lossless"})
  assert response.status_code == 200
  assert len(response.content) <= len(data)


def test_compress_errors(client):
  assert client.post("/pdf/compress", files=[pdf_file(b"%PDF broken")]).status_code == 400
  assert client.post("/pdf/compress", files=[pdf_file(make_pdf())], data={"level": "max"}).status_code == 422
  locked = make_pdf(encryption=pikepdf.Encryption(user="pw", owner="pw"))
  assert client.post("/pdf/compress", files=[pdf_file(locked)]).status_code == 400
