"""Read a page in the language it's in: English and Chinese, or Khmer (and English)."""

from enum import StrEnum

import numpy as np
from PIL import Image

from app.khmer import is_khmer
from app.khmer_ocr import read_quad, run_khmer_ocr
from app.ocr import MIN_SCORE, run_ocr

# The English/Chinese model is sure of its own languages (0.88 and up, also on blurry
# photos) and not of Khmer (0.36–0.88): the Khmer model looks at lines below this...
UNSURE = 0.9
# ...at most this many of them, longest first (each takes up to half a second)...
MAX_CHECKED = 4
# ...and it's Khmer when that model is sure, and reads mostly Khmer letters
SURE = 0.8
KHMER_SHARE = 0.5


class Language(StrEnum):
  AUTO = "auto"
  ENGLISH_CHINESE = "en-zh"
  KHMER = "km"  # and English


def _has_chinese(text: str) -> bool:
  return any(0x3400 <= ord(ch) <= 0x9FFF for ch in text)


def _width(line: dict) -> float:
  (x0, y0), (x1, y1) = line["bbox"][:2]
  return float(np.hypot(x1 - x0, y1 - y0))


def is_khmer_page(image: Image.Image, lines: list[dict]) -> bool:
  """Is there Khmer in the image? `lines` is what run_ocr(image, min_score=0) made of it."""
  unsure = sorted((line for line in lines if line["confidence"] < UNSURE), key=_width, reverse=True)
  # The Khmer model can't read Chinese: a Chinese page with a little Khmer stays Chinese
  chinese = sum(line["confidence"] >= UNSURE and _has_chinese(line["text"]) for line in lines)
  if not unsure or chinese >= len(unsure):
    return False
  rgb = np.asarray(image.convert("RGB"))
  for line in unsure[:MAX_CHECKED]:
    text, score = read_quad(rgb, np.float32(line["bbox"]))
    letters = [ch for ch in text if ch.isalnum() or is_khmer(ch)]
    if score >= SURE and sum(map(is_khmer, letters)) > KHMER_SHARE * len(letters):
      return True
  return False


def read_lines(
    image: Image.Image, language: Language, words: bool = False, khmer_image: Image.Image | None = None
) -> tuple[list[dict], Language]:
  """The lines of text, and the language they were read in (never AUTO).

  `khmer_image` is the image to read Khmer from, when that's another size.
  """
  if language is not Language.KHMER:
    lines = run_ocr(image, words=words, min_score=0)
    if language is Language.ENGLISH_CHINESE or not is_khmer_page(image, lines):
      return [line for line in lines if line["confidence"] >= MIN_SCORE], Language.ENGLISH_CHINESE
  return run_khmer_ocr(khmer_image or image), Language.KHMER
