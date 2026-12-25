import io
from pathlib import Path

import pytest
from PIL import Image

from app import face

pytestmark = pytest.mark.skipif(not face.MODEL.exists(), reason="needs the model: uv run apps/api-ocr/get_model.py")

PORTRAIT = Path(__file__).parent / "data" / "portrait.jpg"  # 512 × 512, see data/README.md


@pytest.fixture
def portrait() -> Image.Image:
  return Image.open(PORTRAIT).convert("RGB")


def upload(client, image: Image.Image, **options):
  data = io.BytesIO()
  image.save(data, "JPEG", **options)
  return client.post("/image/face", files={"file": ("photo.jpg", data.getvalue(), "image/jpeg")})


def test_finds_the_face(client, portrait):
  response = upload(client, portrait)
  assert response.status_code == 200
  body = response.json()
  assert (body["width"], body["height"], body["faces"]) == (512, 512, 1)
  found = body["face"]
  # The face is in the upper middle; the person's right eye is on the left of the photo
  assert 160 < found["x"] < 200 and 50 < found["y"] < 80
  assert found["right_eye"]["x"] < found["nose"]["x"] < found["left_eye"]["x"]
  assert found["right_eye"]["y"] < found["nose"]["y"] < found["mouth_right"]["y"]
  # The chin, measured by hand at about y 167, is below the mouth and above the box's bottom
  assert 160 < found["chin"] < 175


def test_upright_from_a_phone_rotation(client, portrait):
  """A phone photo stored sideways, with its rotation in EXIF: positions are for the upright photo."""
  sideways = portrait.rotate(90, expand=True)  # stored turned left...
  exif = Image.Exif()
  exif[0x0112] = 6  # ...and marked "turn right to show"
  body = upload(client, sideways, exif=exif.tobytes()).json()
  assert 160 < body["face"]["x"] < 200 and 160 < body["face"]["chin"] < 175


def test_tilted_head(client, portrait):
  # Still found; the page lets people straighten it
  tilted = portrait.rotate(-15, resample=Image.BICUBIC, fillcolor="white")
  response = upload(client, tilted)
  assert response.status_code == 200
  assert response.json()["faces"] == 1


def test_largest_of_several_faces(client, portrait):
  group = Image.new("RGB", (900, 512), "white")
  group.paste(portrait.resize((256, 256)), (0, 128))  # a smaller person on the left
  group.paste(portrait, (388, 0))
  body = upload(client, group).json()
  assert body["faces"] == 2
  assert body["face"]["x"] > 388


def test_no_face(client):
  response = upload(client, Image.new("RGB", (600, 600), "#dfe6ea"))
  assert response.status_code == 400
  assert "No face was found" in response.json()["detail"]


def test_not_an_image(client):
  response = client.post("/image/face", files={"file": ("photo.jpg", b"not a photo", "image/jpeg")})
  assert response.status_code == 400
