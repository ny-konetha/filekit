import io

import pytest
from PIL import Image, ImageDraw

from app import background

pytestmark = pytest.mark.skipif(not background.MODEL.exists(), reason="needs the model: uv run apps/api-ocr/get_model.py")


def upload(client, image: Image.Image, kind="JPEG", **options):
  data = io.BytesIO()
  image.save(data, kind, **options)
  return client.post("/image/background-mask", files={"file": (f"photo.{kind.lower()}", data.getvalue(), f"image/{kind.lower()}")})


@pytest.fixture
def ball() -> Image.Image:
  """A red ball on a light wall, left of the middle."""
  image = Image.new("RGB", (900, 600), "#dfe6ea")
  ImageDraw.Draw(image).ellipse((150, 150, 450, 450), fill="#c81e1e")
  return image


def test_mask_keeps_the_subject(client, ball):
  response = upload(client, ball)
  assert response.status_code == 200
  assert response.headers["content-type"] == "image/png"
  mask = Image.open(io.BytesIO(response.content))
  assert (mask.mode, mask.size) == ("LA", ball.size)
  alpha = mask.getchannel("A")
  assert alpha.getpixel((300, 300)) > 240
  assert [alpha.getpixel(corner) for corner in ((5, 5), (890, 5), (5, 590), (800, 300))] == pytest.approx([0] * 4, abs=15)


def test_photo_rotation_is_applied(client, ball):
  exif = Image.Exif()
  exif[0x0112] = 6  # shown turned 90° clockwise, like a phone held upright
  mask = Image.open(io.BytesIO(upload(client, ball, exif=exif).content))
  assert mask.size == (600, 900)
  assert mask.getchannel("A").getpixel((300, 300)) > 240


def test_nothing_to_keep(client):
  response = upload(client, Image.new("RGB", (400, 300), "white"))
  assert response.status_code == 400
  assert "No clear subject" in response.json()["detail"]


def test_not_an_image(client):
  response = client.post("/image/background-mask", files={"file": ("x.png", b"not an image", "image/png")})
  assert response.status_code == 400
  assert response.json()["detail"] == "Could not read image 'x.png'"


def test_too_many_pixels(client, monkeypatch, ball):
  monkeypatch.setattr(background, "MAX_MEGAPIXELS", 0.1)
  assert "too large" in upload(client, ball).json()["detail"]
