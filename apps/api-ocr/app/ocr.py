import io
import math
import statistics

import cv2  # from rapidocr's dependencies (opencv-python-headless in the image)
import numpy as np
from PIL import Image, ImageOps
from rapidocr_onnxruntime import RapidOCR

# Created at import time so Lambda loads the models during the init phase,
# and warm invocations reuse them. Models ship inside the wheel (no download).
engine = RapidOCR()

# A blank gap in the ink between two characters is a word space when it is wider
# than this (relative to the line height)...
WORD_GAP = 0.22
# ...and clearly wider than the line's usual letter gap (letter-spaced text such
# as "W W W . S I T E . C O M" has wide gaps everywhere: those aren't spaces)
WORD_GAP_VS_LETTER_GAP = 2.5
# Inside numbers, blank gaps mislead (a narrow "1" leaves wide margins, as in
# "120.00"), but digits are almost always the same width: a space ("082 345
# 6789") makes the step from one digit's centre to the next this much longer
DIGIT_SPACE_PITCH = 1.35
MAX_ANGLE_FOR_SPACING = 3  # degrees; skip space recovery on rotated lines
# The detector's angle for a short box (one word) is unreliable: boxes this short
# and only slightly tilted are treated as level
SHORT_BOX_RATIO = 5  # width / height
MAX_SHORT_BOX_TILT = 8  # degrees
# The recogniser sometimes returns Chinese-style punctuation in Latin text
# ("Any City，"); map full-width forms back to ASCII when a line has no CJK text
FULL_WIDTH = {code: code - 0xFEE0 for code in range(0xFF01, 0xFF5F)} | {ord("。"): ".", ord("、"): ","}
# Small images (e.g. screenshots) are upscaled first: OCR and layout measurements
# are much more reliable when body text is at least ~20 px tall
UPSCALE_BELOW = 1600  # pixels, longest side
MIN_SCORE = 0.5  # lines the recogniser is less sure of are dropped


def load_image(data: bytes) -> Image.Image:
  """Decode an upload upright (phone photos carry their rotation in EXIF), as RGB."""
  return ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")


def upscale_small(image: Image.Image) -> Image.Image:
  if max(image.size) >= UPSCALE_BELOW:
    return image
  return image.resize((image.width * 2, image.height * 2), Image.LANCZOS)


def crop_to_paper(image: Image.Image) -> Image.Image:
  """Cut away a dark frame around the page (a screenshot border, a table under a photo).

  Crops to the largest bright area only when dark surroundings enclose it on all
  four sides, so a page that merely has a dark banner along one edge is kept whole.
  """
  gray = np.asarray(image.convert("L"))
  height, width = gray.shape
  threshold, bright = cv2.threshold(gray, 0, 1, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
  contours, _ = cv2.findContours(bright, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
  if not contours:
    return image
  paper = max(contours, key=cv2.contourArea)
  x, y, w, h = cv2.boundingRect(paper)
  if w * h < 0.3 * width * height or min(x, y, width - x - w, height - y - h) < 1:
    return image
  outside = np.ones_like(bright, dtype=bool)
  outside[y:y + h, x:x + w] = False
  if (gray[outside] <= threshold).mean() < 0.85:
    return image  # the surroundings aren't a dark frame
  # Paint what's left of the frame (rounded corners, the blurred edge) in the
  # paper's colour, so it isn't mistaken for borders
  inside = np.zeros_like(bright)
  cv2.drawContours(inside, [paper], -1, 1, thickness=cv2.FILLED)
  inside = cv2.erode(inside, np.ones((7, 7), np.uint8)).astype(bool)
  rgb = np.asarray(image.convert("RGB")).copy()
  rgb[~inside] = np.median(rgb[inside], axis=0).astype(np.uint8)
  return Image.fromarray(rgb[y:y + h, x:x + w])


def _may_have_space(before: str, left: str, right: str) -> bool:
  """Could a word space sit between these two characters?

  Never around a decimal point or thousands separator ("120.00", "1,343").
  Between two digits only where the digit spacing says so (see DIGIT_SPACE_PITCH).
  """
  if not (left.isascii() and right.isascii()) or " " in (left, right):
    return False
  if left.isalnum() and right.isalnum():
    return True
  if left == "." and right.isdigit():
    return before.isalpha()  # "no. 2024", but never a decimal point like "45.50"
  if left in ":;!?)%&" and (right.isalnum() or right in "#($&\"'"):
    return True  # "No: #1234", "Date: 25/01", "& Co"
  if left in ".," and right.isalpha():
    return True
  if left == "," and right.isdigit():
    return before.isalpha()  # "Limpopo, 1234", but never "1,343"
  return left.isalnum() and right in "(&#"


def _blank_run(ink_columns: np.ndarray, a: float, b: float) -> int:
  """Longest run of ink-free columns between two x positions."""
  longest = gap = 0
  for has_ink in ink_columns[max(int(a), 0):max(int(b), 0)]:
    gap = 0 if has_ink else gap + 1
    longest = max(longest, gap)
  return longest


def _ink_runs(ink_columns: np.ndarray) -> list[tuple[int, int]]:
  """(first, last) column of each run of ink: roughly one per glyph."""
  edges = np.diff(np.concatenate(([0], ink_columns.astype(np.int8), [0])))
  return list(zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1) - 1))


def _glyph_at(glyphs: list[tuple[int, int]], left: float, right: float) -> int | None:
  """Index of the ink run overlapping a character box the most."""
  best, best_overlap = None, 0.0
  for index, (first, last) in enumerate(glyphs):
    overlap = min(right, last + 1) - max(left, first)
    if overlap > best_overlap:
      best, best_overlap = index, overlap
  return best


def _restore_spaces(gray: np.ndarray, box, chars: list[str], char_boxes: list) -> tuple[str, list[dict]] | None:
  """Re-insert word spaces the recogniser dropped, using gaps in the ink.

  The recogniser sometimes reads "Jane Doe" as "JaneDoe". For each pair of
  neighbouring characters that could be separated by a space, look for a blank
  vertical strip between them. Returns the text and its words with their
  approximate x extents, or None when the character data can't be used.
  """
  if not chars or len(chars) != len(char_boxes):
    return None
  (x0, y0), (x1, y1) = box[0], box[1]
  if abs(math.degrees(math.atan2(y1 - y0, x1 - x0))) > MAX_ANGLE_FOR_SPACING:
    return None

  ys = [p[1] for p in box]
  top, bottom = max(int(min(ys)), 0), min(int(max(ys)) + 1, gray.shape[0])
  line_height = bottom - top
  if line_height < 6:
    return None
  band = gray[top:bottom]
  threshold, _ = cv2.threshold(band, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
  ink = band <= threshold
  if ink.mean() > 0.5:
    ink = ~ink  # light text on a dark background
  # Ignore specks: a column counts as ink when a few pixels in it are ink
  ink_columns = ink.sum(axis=0) >= max(1, line_height // 15)

  lefts = [min(p[0] for p in b) for b in char_boxes]
  rights = [max(p[0] for p in b) for b in char_boxes]
  centres = [(left + right) / 2 for left, right in zip(lefts, rights)]
  gaps = [
      _blank_run(ink_columns, centres[i - 1], centres[i]) if chars[i - 1] != " " and chars[i] != " " else None
      for i in range(1, len(chars))
  ]
  letter_gaps = [g for g, i in zip(gaps, range(1, len(chars))) if g is not None and chars[i - 1].isalpha() and chars[i].isalpha()]
  typical_gap = statistics.median(letter_gaps) if letter_gaps else 0
  min_gap = max(WORD_GAP * line_height, WORD_GAP_VS_LETTER_GAP * typical_gap)
  # Digit positions from the ink itself (each digit is a separate blob of ink
  # columns): the recogniser's character positions are too rough for this
  glyphs = _ink_runs(ink_columns)
  steps = {}
  for i in range(1, len(chars)):
    if chars[i - 1].isdigit() and chars[i].isdigit():
      a, b = _glyph_at(glyphs, lefts[i - 1], rights[i - 1]), _glyph_at(glyphs, lefts[i], rights[i])
      if a is not None and b is not None and a < b:
        steps[i] = sum(glyphs[b]) / 2 - sum(glyphs[a]) / 2
  digit_pitch = statistics.median(steps.values()) if len(steps) >= 3 else None

  def is_space(i: int, gap: int) -> bool:
    if chars[i - 1].isdigit() and chars[i].isdigit():
      return gap > min_gap and digit_pitch is not None and i in steps and steps[i] > DIGIT_SPACE_PITCH * digit_pitch
    return gap > min_gap

  # Build the text and its words (with the x extent of their character boxes)
  words: list[dict] = []
  current = {"text": chars[0], "x0": lefts[0], "x1": rights[0]} if chars[0] != " " else None
  for i in range(1, len(chars)):
    gap = gaps[i - 1]
    split = chars[i] == " " or (
        gap is not None
        and _may_have_space(chars[i - 2] if i >= 2 else "", chars[i - 1], chars[i])
        and is_space(i, gap)
    )
    if split and current:
      words.append(current)
      current = None
    if chars[i] == " ":
      continue
    if current is None:
      current = {"text": chars[i], "x0": lefts[i], "x1": rights[i]}
    else:
      current["text"] += chars[i]
      current["x1"] = rights[i]
  if current:
    words.append(current)
  return " ".join(word["text"] for word in words), words


def run_ocr(image: bytes | Image.Image, words: bool = False, min_score: float = MIN_SCORE) -> list[dict]:
  """OCR an encoded image or a PIL image; returns one entry per detected line.

  With `words`, each line also gets "words": [{"text", "x0", "x1"}] (pixels),
  when the recogniser's character positions allow it.
  """
  if isinstance(image, bytes):
    image = load_image(image)
  image = image.convert("RGB")
  # The engine keeps its options between calls, also for other threads: always the same ones
  results, _ = engine(image, return_word_box=True, text_score=0)
  gray = np.asarray(image.convert("L"))

  lines = []
  for result in results or []:
    box, text, score = _level_short_box(result[0]), result[1], result[2]
    if score < min_score:
      continue
    restored = _restore_spaces(gray, box, result[4], result[3]) if len(result) >= 5 else None
    line = {
        "text": restored[0] if restored else text,
        "confidence": round(float(score), 4),
        "bbox": [[int(x), int(y)] for x, y in box],
    }
    if not any(_is_cjk_ideograph(ch) for ch in line["text"]):
      line["text"] = line["text"].translate(FULL_WIDTH)
      for word in restored[1] if restored else []:
        word["text"] = word["text"].translate(FULL_WIDTH)
    if words and restored:
      line["words"] = restored[1]
    lines.append(line)
  return lines


def _level_short_box(box):
  (x0, y0), (x1, y1), _, (x3, y3) = box
  width, height = math.hypot(x1 - x0, y1 - y0), math.hypot(x3 - x0, y3 - y0)
  angle = abs(math.degrees(math.atan2(y1 - y0, x1 - x0)))
  if not height or width > SHORT_BOX_RATIO * height or angle > MAX_SHORT_BOX_TILT:
    return box
  xs, ys = [p[0] for p in box], [p[1] for p in box]
  return [[min(xs), min(ys)], [max(xs), min(ys)], [max(xs), max(ys)], [min(xs), max(ys)]]


def _is_cjk_ideograph(ch: str) -> bool:
  return 0x3400 <= ord(ch) <= 0x9FFF or 0x20000 <= ord(ch) <= 0x2FA1F


def lines_to_text(lines: list[dict]) -> str:
  return "\n".join(line["text"] for line in lines)
