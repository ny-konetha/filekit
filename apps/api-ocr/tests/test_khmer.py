import io

import numpy as np
import pypdfium2 as pdfium
import pytest
from PIL import Image, ImageFilter
from reportlab.pdfgen import canvas

from app import khmer_ocr
from app.khmer import clusters, draw_khmer, shape
from app.layout_pdf import analyze_page, even_light, straighten
from app.pdf_fonts import font_runs, run_width

LINES = [
    "ព្រះរាជាណាចក្រកម្ពុជា",
    "ក្រុមហ៊ុនសូមបញ្ជាក់ថា លោក សុខ ដារ៉ា បានធ្វើការនៅទីនេះ",
    "ចាប់ពីថ្ងៃទី ១៥ ខែ មករា ឆ្នាំ ២០២៣ រហូតដល់បច្ចុប្បន្ន",
    "Email: info@example.com Tel: 012 345 678",
]
needs_model = pytest.mark.skipif(not khmer_ocr.MODEL.exists(), reason="needs the model: uv run apps/api-ocr/get_model.py")


def page_text(pdf: bytes) -> str:
  document = pdfium.PdfDocument(pdf)
  return "\n".join(document[i].get_textpage().get_text_range() for i in range(len(document))).replace("\r\n", "\n")


def picture(*texts: str) -> bytes:
  """Lines of text as an image, in whatever font can show them."""
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=(560, 40 * len(texts) + 60))
  for number, line in enumerate(texts):
    text, x, y = pdf.beginText(), 30.0, 40 * (len(texts) - number)
    for font, chunk in font_runs(line):
      if font.startswith("Battambang"):
        x += draw_khmer(text, chunk, font, 15, x, y)
      else:
        text.setTextOrigin(x, y)
        text.setFont(font, 15)
        text.textOut(chunk)
        x += run_width(chunk, font, 15)
    pdf.drawText(text)
  pdf.save()
  image = io.BytesIO()
  pdfium.PdfDocument(buffer.getvalue())[0].render(scale=2).to_pil().save(image, "PNG")
  return image.getvalue()


@pytest.fixture(scope="module")
def letter_png() -> bytes:
  """A short letter in Khmer, as an image."""
  return picture(*LINES)


def test_clusters_keep_letters_whole():
  assert clusters("ស្ត្រី ២A") == ["ស្ត្រី", " ", "២", "A"]


def test_words_with_khmer_keep_one_font():
  assert font_runs("លេខ៖ ០១២/២៤ No. 5") == [("Battambang", "លេខ៖ ០១២/២៤ "), ("Helvetica", "No. 5")]


def test_letters_are_stacked():
  # The subscripts take no room of their own, and go below the line
  stacked, plain = shape("ស្ត្រី"), shape("សតរី")
  assert stacked.width < 0.75 * plain.width
  assert stacked.descender > plain.descender + 0.1


@needs_model
@pytest.mark.parametrize("layout", ["original", "flow"])
def test_image_to_khmer_pdf(client, letter_png, layout):
  response = client.post(
      "/image/to-text-pdf",
      files={"files": ("letter.png", letter_png, "image/png")},
      data={"language": "km", "layout": layout},
  )
  assert response.status_code == 200
  assert [line for line in LINES if line not in page_text(response.content)] == []


@needs_model
def test_extract_khmer_text(client, letter_png):
  response = client.post("/image/extract-text", files={"file": ("letter.png", letter_png, "image/png")}, data={"language": "km"})
  assert response.status_code == 200
  body = response.json()
  assert body["text"].split("\n") == LINES
  # Boxes are in the upload's pixels, though small images are read enlarged
  width, height = Image.open(io.BytesIO(letter_png)).size
  assert all(0 <= x <= width and 0 <= y <= height for line in body["lines"] for x, y in line["bbox"])
  assert body["lines"][-1]["bbox"][0][1] > height / 2


@needs_model
def test_a_line_longer_than_the_model_takes():
  text = "ព្រះរាជាណាចក្រកម្ពុជា ជាតិ សាសនា ព្រះមហាក្សត្រ " * 5
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=(shape(text).width * 15 + 60, 60))
  line = pdf.beginText()
  draw_khmer(line, text, "Battambang", 15, 30, 25)
  pdf.drawText(line)
  pdf.save()
  crop = np.asarray(pdfium.PdfDocument(buffer.getvalue())[0].render(scale=2).to_pil().convert("RGB"))[30:100]
  assert crop.shape[1] > 2 * khmer_ocr.MAX_RATIO * crop.shape[0] * 0.5
  assert "".join(ch for ch, _, _ in khmer_ocr._read_line(crop)).split() == text.split()


def blurred(png: bytes) -> bytes:
  """A bad phone photo: out of focus, with a shadow and strong compression."""
  buffer = io.BytesIO()
  shaded(Image.open(io.BytesIO(png)).convert("RGB").filter(ImageFilter.GaussianBlur(1.6))).save(buffer, "JPEG", quality=40)
  return buffer.getvalue()


ENGLISH = ["Quarterly Service Report", "All scheduled visits were carried out on time.", "Total 1,250.00"]
CHINESE = ["季度服务报告", "本报告涵盖上一季度完成的维护工作。"]


@needs_model
@pytest.mark.parametrize("damage", [lambda png: png, blurred], ids=["clean", "blurred"])
@pytest.mark.parametrize(
    ("texts", "expected"),
    [
        (LINES, "km"),
        (LINES[:1], "km"),
        (["០១២ ៣៤៥ ៦៧៨", "២០២៤"], "km"),
        ([*ENGLISH, LINES[1]], "km"),  # one line of Khmer: the Khmer model reads the English too
        (ENGLISH, "en-zh"),
        (CHINESE, "en-zh"),
        ([ENGLISH[1], *CHINESE], "en-zh"),
        (["012 345 678", "45.50"], "en-zh"),
    ],
    ids=["khmer", "one-line", "khmer-numbers", "mostly-english", "english", "chinese", "chinese-english", "numbers"],
)
def test_the_language_is_found(client, texts, expected, damage):
  response = client.post("/image/extract-text", files={"file": ("a.png", damage(picture(*texts)), "image/png")})
  assert response.status_code == 200
  assert response.json()["language"] == expected


@needs_model
def test_automatic_pdf_is_in_khmer(client, letter_png):
  response = client.post("/image/to-text-pdf", files={"files": ("a.png", letter_png, "image/png")})
  assert [line for line in LINES if line not in page_text(response.content)] == []


def test_clear_english_does_not_need_the_khmer_model(client, monkeypatch):
  monkeypatch.setattr(khmer_ocr, "_session", lambda: pytest.fail("the Khmer model was loaded"))
  response = client.post("/image/extract-text", files={"file": ("a.png", picture(*ENGLISH), "image/png")})
  assert response.json()["text"].split("\n") == ENGLISH


def test_an_image_without_text(client):
  buffer = io.BytesIO()
  Image.new("RGB", (400, 300), "white").save(buffer, "PNG")
  body = client.post("/image/extract-text", files={"file": ("a.png", buffer.getvalue(), "image/png")}).json()
  assert (body["has_text"], body["language"]) == (False, "en-zh")


def test_an_unknown_language_is_refused(client, letter_png):
  response = client.post("/image/to-text-pdf", files={"files": ("a.png", letter_png, "image/png")}, data={"language": "xx"})
  assert response.status_code == 422


def shaded(image: Image.Image) -> Image.Image:
  """Darker towards the left, like a photo with a shadow on it."""
  return Image.fromarray((np.asarray(image) * np.linspace(0.6, 1, image.width)[None, :, None]).astype(np.uint8))


@needs_model
def test_a_shadow_is_not_a_shaded_area_or_bold(letter_png):
  photo = even_light(shaded(Image.open(io.BytesIO(letter_png)).convert("RGB")))
  page = analyze_page(photo, khmer_ocr.run_khmer_ocr(photo))
  assert page.regions == []
  assert [word.text for line in page.lines for word in line.words if word.bold] == []


def test_even_light_keeps_coloured_areas():
  image = Image.new("RGB", (800, 800), "white")
  image.paste((40, 90, 180), (100, 100, 700, 200))
  assert even_light(image) is image
  evened = np.asarray(even_light(shaded(image)))
  assert evened[600, 60].min() > 240  # paper, where the shadow was
  assert np.abs(evened[150, [120, 680]].astype(int) - (40, 90, 180)).max() < 12


def test_a_shadow_is_not_taken_for_a_tilt(letter_png):
  """A phone photo: slightly tilted, and darker on one side."""
  image = Image.open(io.BytesIO(letter_png)).convert("RGB").rotate(-1.5, resample=Image.BICUBIC, expand=True, fillcolor="white")
  photo = shaded(image)
  level = straighten(photo)
  # Turned back by 1.5° the box grows a little more; by 8° the wrong way it would grow a lot
  assert level.height < photo.height + 0.04 * photo.width
  assert level.size != photo.size


@needs_model
def test_khmer_image_to_word_and_excel(client, letter_png):
  import io

  from docx import Document
  from openpyxl import load_workbook

  # The language is found out by itself
  response = client.post("/image/to-word", files={"files": ("letter.png", letter_png, "image/png")})
  assert response.status_code == 200
  text = "\n".join(p.text for p in Document(io.BytesIO(response.content)).paragraphs)
  assert [line for line in LINES if line not in text] == []

  response = client.post("/image/to-excel", files={"files": ("letter.png", letter_png, "image/png")})
  assert response.status_code == 200
  cells = [c for row in load_workbook(io.BytesIO(response.content)).active.iter_rows(values_only=True) for c in row]
  assert all(line in cells for line in LINES[:2])


def test_images_with_too_much_khmer(client, monkeypatch):
  from app import pdf_ocr

  monkeypatch.setattr(pdf_ocr.Deadline.__init__, "__defaults__", (0, pdf_ocr.TOO_MUCH_KHMER))
  response = client.post("/image/to-word", files={"files": ("a.png", picture(*ENGLISH), "image/png")})
  assert response.status_code == 400
  assert response.json()["detail"] == pdf_ocr.TOO_MUCH_KHMER_IMAGES


@needs_model
def test_khmer_pdf_extract_text(client, letter_png):
  from tests.test_word import khmer_pdf

  scan = io.BytesIO()
  Image.open(io.BytesIO(letter_png)).convert("RGB").save(scan, "PDF", resolution=144)
  for pdf in (khmer_pdf(), scan.getvalue()):  # Khmer stored wrong, and a scan
    response = client.post("/pdf/extract-text", files={"file": ("k.pdf", pdf, "application/pdf")})
    assert response.status_code == 200
    assert response.json()["pages"][0]["language"] == "km"
    assert [line for line in LINES if line not in response.json()["text"]] == []
