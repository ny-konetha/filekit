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


@pytest.mark.parametrize("target_kb", [30, 100])
def test_compress_to_a_target_size(client, photo_pdf, target_kb):
  response = client.post("/pdf/compress", files=[pdf_file(photo_pdf)], data={"target_kb": str(target_kb)})
  assert response.status_code == 200
  assert len(response.content) <= target_kb * 1024
  assert len(pikepdf.open(io.BytesIO(response.content)).pages) == 1


def test_target_size_compresses_only_as_much_as_needed(client, photo_pdf):
  def compressed(target_kb):
    return client.post("/pdf/compress", files=[pdf_file(photo_pdf)], data={"target_kb": str(target_kb)}).content
  # A roomier target keeps more quality, so a bigger file
  assert len(compressed(30)) < len(compressed(100)) <= 100 * 1024


def test_target_size_already_met(client):
  data = make_pdf(3)
  response = client.post("/pdf/compress", files=[pdf_file(data)], data={"target_kb": "1000"})
  assert response.status_code == 200
  assert len(response.content) <= len(data)


def test_target_size_out_of_reach(photo_pdf):
  # Below what any setting can reach: the smallest version comes back, marked as such
  from app.pdf_compress import compress_to_size
  result = compress_to_size(photo_pdf, 1024)
  assert result.reached is False
  assert len(result.data) < len(photo_pdf)
  assert len(pikepdf.open(io.BytesIO(result.data)).pages) == 1


@pytest.mark.parametrize("target_kb", ["5", "60000", "a lot"])
def test_target_size_limits(client, target_kb):
  response = client.post("/pdf/compress", files=[pdf_file(make_pdf())], data={"target_kb": target_kb})
  assert response.status_code == 422
