"""Original layout mode: redraw OCR text where it was in the image.

Each word is drawn at its original position, size, colour and weight
(regular/bold), matched to its original width. Shaded areas (e.g. table header
rows) and ruling lines (table borders, dividers, underlines) are detected in the
image and redrawn as vector shapes in their own colours. The result is real,
selectable text that keeps the document's alignment, tables and font sizes.
"""

import io
import math
import statistics
from dataclasses import dataclass, field

import cv2  # from rapidocr's dependencies (opencv-python-headless in the image)
import numpy as np
from PIL import Image
from reportlab.pdfgen import canvas

from app.khmer import draw_khmer, has_khmer, is_khmer, shape
from app.pdf_fonts import (
  BOLD_FONTS,
  KHMER_FONTS,
  PAGE_SIZES,
  PageSize,
  font_runs,
  is_cjk,
  run_width,
)

PAGE_MARGIN_PT = 28  # about 1 cm

# --- Text metrics, in em (Helvetica / Arial-like fonts) ---
ASCENDER = 0.72  # top of capitals, digits and letters like b, d, h
X_HEIGHT = 0.52  # top of letters like a, c, e
DESCENDER = 0.21  # bottom of letters like g, p, y
COMMA_DESCENDER = 0.14  # commas and semicolons hang lower than the baseline, but less
CJK_TOP, CJK_DESCENDER = 0.80, 0.08
ASCENDER_CHARS = set("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789bdfhiklt!?\"'#$%&/\\|()[]{}@^*")
DESCENDER_CHARS = set("gjpqyQ()[]{}|@_")
# Fallback when the ink can't be measured (rotated lines):
# box height ≈ (top + descender + BOX_PADDING) × size; baseline sits
# (descender + BOTTOM_PADDING) × size above the box bottom.
BOX_PADDING = 0.27
BOTTOM_PADDING = 0.17
BOX_WIDTH_PADDING = 1.02  # detection boxes are ~2% wider than the ink
SIDE_BEARING = 0.04  # blank space, in em, before the first and after the last glyph

# --- Analysis thresholds ---
SIZE_SNAP = 0.08  # sizes within 8% of each other are the same font size
BOLD_RATIO = 1.15  # strokes this much thicker than the page's typical text are bold
MIN_BOLD_CHARS = 3  # shorter words are too small to judge: they follow their line
MIN_CONTRAST = 40  # below this, the colour sample is unreliable: use black
REGION_CONTRAST = 8  # shaded areas are at least this much darker than the page (0–255)
# Strong fills (a coloured header row) and light ones (grey zebra rows) are found
# separately, so touching areas of different shades don't merge into one
STRONG_REGION_CONTRAST = 40
MIN_STYLE_GROUP = 5  # words of one size and colour needed to judge bold within the group
MAX_REGION_SHARE = 0.4  # bigger "shaded areas" are the paper itself (e.g. a photo)
RULE_CONTRAST = 15  # line pixels are at least this much darker than their surroundings
MAX_ANGLE_FOR_INK = 3  # degrees; rotated lines use the box-based fallback
ROW_GAP = 0.15  # blank rows (× box height) that separate a line's ink from stray marks
MIN_H_SCALE = 60  # % narrowest squeeze of letters (for condensed fonts)
LIGHT_TILES = 16  # per side of the page, to find how the light falls on a photo
LIGHT_TOLERANCE = 10  # paper is at most this far from the smooth slope of the light (0–255)
MIN_PAPER_SHARE = 0.6  # with less plain paper than this, the light can't be judged
EVEN_ENOUGH = 0.92  # darkest ÷ brightest paper: scans and screenshots are left untouched
MAX_KHMER_H_SCALE = 1.3  # widest stretch of Khmer letters (fonts differ a lot in width)
MAX_SKEW = 8  # degrees; photos tilted further than this are left as they are
MIN_SKEW = 0.2  # degrees; smaller tilts aren't worth resampling the image for


@dataclass
class Word:
  text: str
  x0: float  # ink left edge, pixels
  x1: float  # ink right edge, pixels
  stroke: float = 0.0  # stroke width relative to font size; used to detect bold
  bold: bool = False
  italic: bool = False  # known for digital PDFs only
  font: str = ""  # font family, when known (digital PDFs)
  size: float = 0.0  # font size when it differs from the line's (digital PDFs); 0 = the line's
  color: tuple[float, float, float] | None = None  # 0–1 RGB, when known (digital PDFs); None = the line's


@dataclass
class TextLine:
  text: str
  quad: list[tuple[float, float]]  # top-left, top-right, bottom-right, bottom-left (pixels)
  color: tuple[float, float, float]  # 0–1 RGB
  size: float  # font size, pixels
  baseline: float  # distance from the box's bottom edge up to the baseline, pixels
  stroke: float = 0.0
  bold: bool = False
  words: list[Word] = field(default_factory=list)  # empty: draw the line as a whole


@dataclass
class Shape:
  x0: float
  y0: float
  x1: float
  y1: float
  color: tuple[float, float, float]


@dataclass
class PageLayout:
  width: int
  height: int
  lines: list[TextLine]
  regions: list[Shape]  # shaded areas
  rules: list[Shape]  # lines: borders, dividers, underlines


# ---------- Light ----------

def _paper_brightness(gray: np.ndarray) -> np.ndarray | None:
  """Brightness of the paper across a photo, as a smooth slope; None if it can't be told.

  Fitted to the brightest part of each tile of the page. Coloured areas don't follow
  the slope of the others, so they are left out, and stay coloured.
  """
  height, width = gray.shape
  tiles = [
      (x / LIGHT_TILES - 0.5, y / LIGHT_TILES - 0.5, float(np.percentile(
          gray[y * height // LIGHT_TILES:(y + 1) * height // LIGHT_TILES, x * width // LIGHT_TILES:(x + 1) * width // LIGHT_TILES], 80)))
      for y in range(LIGHT_TILES) for x in range(LIGHT_TILES)
  ]
  x, y, light = np.array(tiles).T + np.array([[0.5 / LIGHT_TILES], [0.5 / LIGHT_TILES], [0]])

  def terms(x, y):
    return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], axis=-1)

  # Least absolute differences (by reweighting): unlike least squares, a dark banner
  # doesn't pull the slope towards itself
  weights = np.ones(len(light))
  for _ in range(30):
    fit, *_ = np.linalg.lstsq(terms(x, y) * weights[:, None], light * weights, rcond=None)
    off = np.abs(light - terms(x, y) @ fit)
    weights = 1 / np.sqrt(np.maximum(off, 0.5))
  if (off < LIGHT_TOLERANCE).mean() < MIN_PAPER_SHARE:
    return None
  columns, rows = np.meshgrid(np.arange(width) / width - 0.5, np.arange(height) / height - 0.5)
  return (terms(columns.astype(np.float32), rows.astype(np.float32)) @ fit.astype(np.float32)).clip(1, 255)


def even_light(image: Image.Image) -> Image.Image:
  """Undo a shadow that darkens one side of a photo, which would look like a shaded
  area, and make the text in it look bold."""
  if min(image.size) < 2 * LIGHT_TILES:
    return image
  paper = _paper_brightness(np.asarray(image.convert("L")))
  if paper is None or paper.min() > EVEN_ENOUGH * paper.max():
    return image
  pixels = np.asarray(image.convert("RGB"), np.float32) * (paper.max() / paper)[..., None]
  return Image.fromarray(pixels.clip(0, 255).astype(np.uint8))


# ---------- Straightening ----------

def _estimate_skew(gray: np.ndarray) -> float:
  """Rotation (degrees, counter-clockwise) that makes the text lines horizontal.

  Rotating a page so its text lines are level makes the row-by-row ink totals
  spikiest (dense text rows, empty gaps between them); search for that angle on
  a small copy of the page, coarse to fine.
  """
  scale = 1000 / max(gray.shape)
  small = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else gray
  # Darker than its surroundings, not than the whole page: a shadow across a photo
  # isn't text, and its edge would be mistaken for the direction of the lines
  ink = cv2.adaptiveThreshold(small, 1, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, RULE_CONTRAST)
  height, width = ink.shape
  centre = (width / 2, height / 2)

  def spikiness(angle: float) -> float:
    matrix = cv2.getRotationMatrix2D(centre, angle, 1.0)
    rotated = cv2.warpAffine(ink, matrix, (width, height), flags=cv2.INTER_NEAREST)
    return float(np.var(rotated.sum(axis=1)))

  best = max(np.arange(-MAX_SKEW, MAX_SKEW + 0.01, 0.5), key=spikiness)
  return float(max(np.arange(best - 0.5, best + 0.51, 0.05), key=spikiness))


def straighten(image: Image.Image) -> Image.Image:
  """Undo a slight tilt (e.g. a phone photo), so text lines and table borders are level."""
  angle = _estimate_skew(np.asarray(image.convert("L")))
  if abs(angle) < MIN_SKEW:
    return image
  fill = tuple(int(c) for c in np.median(np.asarray(image.convert("RGB")).reshape(-1, 3), axis=0))
  # PIL and OpenCV both treat positive angles as counter-clockwise
  return image.convert("RGB").rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=fill)


# ---------- Measuring text ----------

def _text_metrics(text: str) -> tuple[float, float]:
  """(ink top, descender) in em for this particular text."""
  if any(is_cjk(ch) for ch in text):
    return CJK_TOP, CJK_DESCENDER
  if has_khmer(text):
    # Depends on the vowels above and subscripts below: measure this text in our font
    shaped = [shape(chunk) for font, chunk in font_runs(text) if font in KHMER_FONTS]
    return max(ASCENDER, *(s.top for s in shaped)), max(s.descender for s in shaped)
  top = ASCENDER if any(ch in ASCENDER_CHARS for ch in text) else X_HEIGHT
  if any(ch in DESCENDER_CHARS for ch in text):
    descender = DESCENDER
  elif any(ch in ",;" for ch in text):
    descender = COMMA_DESCENDER
  else:
    descender = 0.0
  return top, descender


def _ink_mask(crop: np.ndarray) -> tuple[np.ndarray, bool]:
  """Text pixels of a crop, and whether the text is lighter than its background."""
  threshold, _ = cv2.threshold(crop, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
  dark = crop <= threshold
  # Ink covers less of the box than the background does
  if dark.sum() <= (~dark).sum():
    return dark, False
  return ~dark, True


def _main_band(counts: np.ndarray, length: int, max_gap: int) -> tuple[int, int] | None:
  """First and last index of the main run of ink, ignoring stray marks.

  Starts at the densest row/column and grows while the blank gaps stay small,
  so a logo above a line, or the edge of a neighbouring line, isn't included.
  """
  has_ink = (counts >= 1) & (counts < 0.9 * length)  # full-length runs are border lines
  if not has_ink.any():
    return None
  centre = int(np.argmax(np.where(has_ink, counts, -1)))
  first = last = centre
  gap = 0
  for i in range(centre - 1, -1, -1):
    gap = 0 if has_ink[i] else gap + 1
    if gap > max_gap:
      break
    if has_ink[i]:
      first = i
  gap = 0
  for i in range(centre + 1, len(has_ink)):
    gap = 0 if has_ink[i] else gap + 1
    if gap > max_gap:
      break
    if has_ink[i]:
      last = i
  return first, last


def _coverage(crop: np.ndarray, ink: np.ndarray, light_text: bool) -> np.ndarray:
  """How much of each pixel is ink (0–1), counting blurred letter edges partially.

  Blur spreads ink over more pixels without changing its total amount, so this
  measures stroke weight the same for sharp black text and soft grey text, where
  a hard threshold makes blurred text look bolder.
  """
  values = crop.astype(float)
  background = float(np.median(values[~ink]))
  core = float(np.percentile(values[ink], 90 if light_text else 10))
  if abs(background - core) < 1:
    return ink.astype(float)
  coverage = np.clip((background - values) / (background - core), 0, 1)
  return coverage * cv2.dilate(ink.astype(np.uint8), np.ones((3, 3), np.uint8))


def _stroke(ink: np.ndarray, coverage: np.ndarray, size: float) -> float:
  """Stroke width ≈ 2 × area / perimeter of the ink shapes, relative to font size."""
  contours, _ = cv2.findContours(ink.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
  perimeter = sum(cv2.arcLength(c, True) for c in contours)
  return 2 * float(coverage.sum()) / perimeter / size if perimeter and size else 0.0


def _analyze_line(rgb: np.ndarray, gray: np.ndarray, ocr_line: dict) -> TextLine:
  text = ocr_line["text"].strip()
  quad = [(float(x), float(y)) for x, y in ocr_line["bbox"]]
  xs, ys = [p[0] for p in quad], [p[1] for p in quad]
  x0, x1 = max(int(min(xs)), 0), min(int(max(xs)) + 1, gray.shape[1])
  y0, y1 = max(int(min(ys)), 0), min(int(max(ys)) + 1, gray.shape[0])
  (tlx, tly), (trx, try_), _, (blx, bly) = quad
  angle = math.degrees(math.atan2(try_ - tly, trx - tlx))
  box_height = math.hypot(blx - tlx, bly - tly)

  # Box-based fallback for size and baseline
  top, descender = _text_metrics(text)
  size = box_height / (top + descender + BOX_PADDING)
  line = TextLine(text, quad, (0.0, 0.0, 0.0), size, (descender + BOTTOM_PADDING) * size)
  if x1 - x0 < 3 or y1 - y0 < 3:
    return line

  crop = gray[y0:y1, x0:x1]
  ink, light_text = _ink_mask(crop)
  if not ink.any() or ink.all():
    return line

  # Colour: the strongest ink pixels (edge pixels are blended with the background)
  text_gray, bg_gray = crop[ink], crop[~ink]
  if abs(float(np.median(text_gray)) - float(np.median(bg_gray))) >= MIN_CONTRAST:
    cutoff = np.percentile(text_gray, 85 if light_text else 15)
    core = ink & ((crop >= cutoff) if light_text else (crop <= cutoff))
    color = tuple(float(c) for c in np.median(rgb[y0:y1, x0:x1][core], axis=0) / 255)
    line.color = (0.0, 0.0, 0.0) if max(color) < 0.25 else color  # snap near-black to black

  if abs(angle) > MAX_ANGLE_FOR_INK:
    return line

  # Size and baseline from the main band of ink: far more precise than the box
  row_counts = ink.sum(axis=1)
  rows = _main_band(row_counts, ink.shape[1], max(1, round(ROW_GAP * box_height)))
  if rows and rows[1] - rows[0] >= 2:
    line.size = (rows[1] - rows[0] + 1) / (top + descender)
    ink_bottom = y0 + rows[1] + 1  # bottom of the descenders (or the baseline if none)
    line.baseline = (bly - ink_bottom) + descender * line.size
    # (needs a few letters: in a lone "4" the biggest drop is under its bar)
    measurable = _letters(text) >= MIN_BOLD_CHARS and not any(is_cjk(ch) or is_khmer(ch) for ch in text)
    base_row = _baseline_row(row_counts[rows[0]:rows[1] + 1]) if measurable else None
    if base_row is not None:
      # Measure from the baseline itself: glyphs that dip below it in some fonts
      # ("/", "(") would otherwise make the text look bigger than it is
      size = (base_row + 1) / top
      if 0.65 * line.size <= size <= 1.2 * line.size:
        line.size = size
        line.baseline = bly - (y0 + rows[0] + base_row + 1)
    ink = ink.copy()
    ink[: rows[0]] = False
    ink[rows[1] + 1:] = False

  coverage = _coverage(crop, ink, light_text)
  line.stroke = _stroke(ink, coverage, line.size)

  # Words: refine each word's extent with the ink, within its neighbours' bounds
  approx = ocr_line.get("words") or [{"text": text, "x0": min(xs), "x1": max(xs)}]
  counts = ink.sum(axis=0)
  for i, word in enumerate(approx):
    left = (approx[i - 1]["x1"] + word["x0"]) / 2 if i else x0
    right = (word["x1"] + approx[i + 1]["x0"]) / 2 if i + 1 < len(approx) else x1
    a, b = max(int(left) - x0, 0), min(math.ceil(right) - x0, ink.shape[1])
    if b - a < 1:
      continue
    band = _main_band(counts[a:b], ink.shape[0], max(1, round(0.6 * line.size)))
    if not band:
      continue
    ink_left, ink_right = a + band[0], a + band[1] + 1
    stroke = _stroke(ink[:, ink_left:ink_right], coverage[:, ink_left:ink_right], line.size)
    line.words.append(Word(word["text"], float(x0 + ink_left), float(x0 + ink_right), stroke))
  return line


def _baseline_row(counts: np.ndarray) -> int | None:
  """Row (within the band) where most letters end: the sharpest drop in ink below the middle."""
  n = len(counts)
  if n < 6:
    return None
  following = np.append(counts[1:], 0).astype(int)
  drops = counts.astype(int) - following
  return n // 2 + int(np.argmax(drops[n // 2:]))


def _snap_sizes(lines: list[TextLine]) -> None:
  """Give lines of (almost) the same size exactly the same size, as in the original."""
  ordered = sorted(lines, key=lambda line: line.size)
  group: list[TextLine] = []
  for line in ordered + [None]:
    if line is not None and group and line.size <= group[0].size * (1 + SIZE_SNAP):
      group.append(line)
      continue
    if group:
      size = statistics.median(member.size for member in group)
      for member in group:
        member.baseline *= size / member.size
        member.size = size
    group = [line] if line is not None else []


def _mark_bold(lines: list[TextLine]) -> None:
  """Bold = strokes clearly thicker than the page's typical (regular) text.

  Judged per word where the word is long enough, so a line like
  "Quotation No: #1234" can have a bold label and a regular value.
  """
  latin_lines = [line for line in lines if line.stroke and not any(is_cjk(ch) for ch in line.text)]
  samples = [line.stroke for line in latin_lines]
  groups: dict[tuple, list[float]] = {}
  for line in latin_lines:
    for word in line.words:
      if word.stroke and _letters(word.text) >= MIN_BOLD_CHARS:
        groups.setdefault(_style(line), []).append(word.stroke)
  words = [stroke for group in groups.values() for stroke in group]
  samples = words or samples
  if len(samples) < 2:
    return
  overall = statistics.median(samples)

  def typical(line: TextLine) -> float:
    # Stroke widths depend on size, colour and blur as well as weight: compare
    # with text of the same style when there is enough of it. A group whose
    # middle is clearly thick is mostly bold (e.g. a header row): use the page's.
    group = groups.get(_style(line), [])
    if len(group) >= MIN_STYLE_GROUP:
      middle = statistics.median(group)
      if middle < BOLD_RATIO * overall:
        return middle
    return overall

  for line in latin_lines:
    reference = typical(line)
    line.bold = line.stroke >= BOLD_RATIO * reference
    for word in line.words:
      long_enough = word.stroke and _letters(word.text) >= MIN_BOLD_CHARS
      word.bold = word.stroke >= BOLD_RATIO * reference if long_enough else line.bold
    # Short words ("No:", "ID:") are bold when they look it and belong to a bold label
    for i, word in enumerate(line.words):
      if _letters(word.text) < MIN_BOLD_CHARS and word.stroke >= BOLD_RATIO * reference:
        neighbours = line.words[max(i - 1, 0):i] + line.words[i + 1:i + 2]
        word.bold = word.bold or any(n.bold and _letters(n.text) >= MIN_BOLD_CHARS for n in neighbours)


def _style(line: TextLine) -> tuple:
  """Lines of one font size and (roughly) one colour."""
  return round(line.size, 1), tuple(round(c * 5) for c in line.color)


def _letters(text: str) -> int:
  return sum(ch.isalnum() for ch in text)


# ---------- Shapes: shaded areas and lines ----------

def _detect_regions(rgb: np.ndarray, gray: np.ndarray, text_size: float) -> list[Shape]:
  """Shaded rectangles: table header rows, highlighted cells, coloured banners."""
  paper = float(np.median(gray))
  any_shade = gray < min(paper - REGION_CONTRAST, 250)
  strong = _solid_areas(gray < paper - STRONG_REGION_CONTRAST, text_size)
  # Light areas: everything shaded outside the strong ones (dark text inside a
  # light area stays part of it, so it leaves no holes)
  margin = cv2.dilate(strong, np.ones((5, 5), np.uint8)).astype(bool)
  light = _solid_areas(any_shade & ~margin, text_size)
  return _region_shapes(rgb, gray, strong) + _region_shapes(rgb, gray, light)


def _solid_areas(mask: np.ndarray, text_size: float) -> np.ndarray:
  """Fill the holes light text leaves in a shaded area, then remove everything
  thinner than a line of text (dark text, borders): only real areas remain."""
  close = max(3, round(text_size * 0.25))
  opening = max(9, round(text_size * 1.3))
  shaded = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (close, close)))
  return cv2.morphologyEx(shaded, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (opening, opening)))


def _region_shapes(rgb: np.ndarray, gray: np.ndarray, shaded: np.ndarray) -> list[Shape]:
  height, width = gray.shape
  regions = []
  # Outer boundaries at every nesting level: shapes inside a frame (e.g. the dark
  # border around a screenshot) are found too, not hidden inside the frame's hole
  contours, hierarchy = cv2.findContours(shaded, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
  for contour, info in zip(contours, hierarchy[0] if hierarchy is not None else []):
    if info[3] != -1:
      continue  # a hole, not a shape
    x, y, w, h = cv2.boundingRect(contour)
    area = w * h
    if area < 0.0005 * width * height or area > MAX_REGION_SHARE * width * height:
      continue
    if cv2.contourArea(contour) < 0.85 * area:
      continue  # not rectangular: probably a picture or a logo
    patch = rgb[y:y + h, x:x + w].reshape(-1, 3)
    patch_gray = gray[y:y + h, x:x + w].reshape(-1)
    # The fill colour is the most common shade; ignore text drawn on top
    fill = patch[np.abs(patch_gray.astype(int) - int(np.median(patch_gray))) < 12]
    color = np.median(fill if len(fill) else patch, axis=0) / 255
    regions.append(Shape(x, y, x + w, y + h, tuple(float(c) for c in color)))
  return regions


def _detect_rules(rgb: np.ndarray, gray: np.ndarray) -> list[Shape]:
  """Long, thin horizontal and vertical lines: table borders, dividers, underlines."""
  height, width = gray.shape
  # Pixels clearly darker than their surroundings; faint edges between two light
  # shades (e.g. a grey cell next to a white one) don't count
  binary = cv2.adaptiveThreshold(255 - gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -RULE_CONTRAST)
  max_thickness = max(6, round(0.01 * min(height, width)))

  rules = []
  for horizontal in (True, False):
    length = max((width if horizontal else height) // 25, 30)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (length, 1) if horizontal else (1, length))
    mask = cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel)
    contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    for contour in contours:
      x, y, w, h = cv2.boundingRect(contour)
      if (h if horizontal else w) > max_thickness:
        continue  # a filled area, not a line
      pixels = rgb[y:y + h, x:x + w][mask[y:y + h, x:x + w] > 0]
      color = np.median(pixels, axis=0) / 255 if len(pixels) else np.zeros(3)
      rules.append(Shape(x, y, x + w, y + h, tuple(float(c) for c in color)))
  return rules


def _inside(shape: Shape, x0: float, y0: float, x1: float, y1: float) -> bool:
  return shape.x0 >= x0 and shape.x1 <= x1 and shape.y0 >= y0 and shape.y1 <= y1


def _part_of_text(shape: Shape, lines: list[TextLine], keep_underlines: bool = False) -> bool:
  """Is this "shape" really part of the letters (thick strokes, letter edges)?

  Real shaded areas and borders extend beyond the text they surround.
  """
  boxes = []
  for line in lines:
    xs, ys = [p[0] for p in line.quad], [p[1] for p in line.quad]
    pad = 0.15 * (max(ys) - min(ys))
    box = (min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad)
    if _inside(shape, *box):
      # A line spanning the whole text is an underline, not part of a letter
      underline = keep_underlines and shape.x1 - shape.x0 >= 0.9 * (max(xs) - min(xs))
      return not underline
    if box[0] < shape.x1 and shape.x0 < box[2] and box[1] < shape.y1 and shape.y0 < box[3]:
      boxes.append(box)
  # Bold letters of several lines merged into one block (e.g. a two-line logo)
  return not keep_underlines and len(boxes) > 1 and _inside(
      shape, min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)
  )


def analyze_page(image: Image.Image, ocr_lines: list[dict]) -> PageLayout:
  rgb = np.asarray(image.convert("RGB"))
  gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
  lines = [_analyze_line(rgb, gray, line) for line in ocr_lines if line["text"].strip()]
  _snap_sizes(lines)
  _mark_bold(lines)
  text_size = statistics.median(line.size for line in lines) if lines else 20.0
  regions = [r for r in _detect_regions(rgb, gray, text_size) if not _part_of_text(r, lines)]
  rules = [
      r for r in _detect_rules(rgb, gray)
      if not _part_of_text(r, lines, keep_underlines=True)
      # edges picked up inside a shaded area, e.g. around light text on a dark fill
      and not any(_inside(r, g.x0 - 2, g.y0 - 2, g.x1 + 2, g.y1 + 2) for g in regions)
  ]
  return PageLayout(image.width, image.height, lines, regions, rules)


# ---------- PDF drawing ----------

def _draw_text(pdf: canvas.Canvas, text: str, bold: bool, x: float, width: float | None, size: float, last: bool = True) -> canvas.PDFTextObject:
  """Text object for `text` starting at ink-left `x`, matched to ink `width` if given."""
  runs = [(BOLD_FONTS.get(font, font) if bold else font, chunk) for font, chunk in font_runs(text)]
  natural = sum(run_width(chunk, font, size) for font, chunk in runs)
  natural_ink = natural - 2 * SIDE_BEARING * size
  if has_khmer(text):
    return _draw_khmer_text(pdf, runs, x, width, size, natural_ink, last)
  h_scale, char_space = 100.0, 0.0
  start = x - SIDE_BEARING * size

  if width is None or natural_ink <= 0:
    pass
  elif _letters(text) <= 2:
    # Too short to measure reliably (glyph side bearings dominate): keep the
    # natural width and centre it on the original ink
    start = x + width / 2 - natural / 2
  elif width >= natural_ink:
    # Wider than Helvetica: widen the letter spacing (as in letter-spaced
    # headings), stretching the letters only a little
    h_scale = min(width / natural_ink * 100, 108)
    gaps = max(len(text) - 1, 1)
    char_space = (width - natural_ink * h_scale / 100) / gaps
  else:
    # Narrower than Helvetica (a condensed font): squeeze the letters
    h_scale = max(width / natural_ink * 100, MIN_H_SCALE)
    start = x - SIDE_BEARING * size * h_scale / 100

  text_object = pdf.beginText(start, 0)
  text_object.setHorizScale(h_scale)
  text_object.setCharSpace(char_space)
  for font, chunk in runs:
    text_object.setFont(font, size)
    text_object.textOut(chunk)
  if not last:
    text_object.textOut(" ")  # viewers don't always see a narrow gap as a space
  return text_object


def _draw_khmer_text(pdf: canvas.Canvas, runs: list[tuple[str, str]], x: float, width: float | None, size: float, natural_ink: float, last: bool) -> canvas.PDFTextObject:
  """Like _draw_text, for text with Khmer. Its stacked letters can't be spaced out, so
  the width is matched by stretching only."""
  h_scale = 1.0
  if width is not None and natural_ink > 0:
    h_scale = min(max(width / natural_ink, MIN_H_SCALE / 100), MAX_KHMER_H_SCALE)
    x += (width - natural_ink * h_scale) / 2  # what stretching couldn't fill
  position = x - SIDE_BEARING * size * h_scale
  text_object = pdf.beginText(position, 0)
  for index, (font, chunk) in enumerate(runs):
    if font in KHMER_FONTS:
      space_after = not last and index == len(runs) - 1  # before the next word, when copied
      position += draw_khmer(text_object, chunk, font, size, position, h_scale=h_scale, space_after=space_after)
    else:
      text_object.setTextOrigin(position, 0)
      text_object.setHorizScale(h_scale * 100)
      text_object.setFont(font, size)
      text_object.textOut(chunk if last or index < len(runs) - 1 else chunk + " ")
      position += run_width(chunk, font, size) * h_scale
  return text_object


def _draw_line(pdf: canvas.Canvas, line: TextLine, to_pt, scale: float) -> None:
  (tlx, tly), (trx, try_), _, (blx, bly) = line.quad
  angle = math.atan2(try_ - tly, trx - tlx)
  size = line.size * scale
  if size <= 0:
    return

  pdf.saveState()
  pdf.translate(*to_pt(blx, bly))
  pdf.rotate(-math.degrees(angle))  # image y points down, PDF y points up
  pdf.translate(0, line.baseline * scale)
  pdf.setFillColorRGB(*line.color)
  if line.words:
    for word in line.words:
      last = word is line.words[-1]
      pdf.drawText(_draw_text(pdf, word.text, word.bold, (word.x0 - blx) * scale, (word.x1 - word.x0) * scale, size, last))
  else:
    # Rotated or unmeasurable line: fit the whole line to its box
    box_width = math.hypot(trx - tlx, try_ - tly) * scale / BOX_WIDTH_PADDING
    pdf.drawText(_draw_text(pdf, line.text, line.bold, 0, box_width, size))
  pdf.restoreState()


def _draw_page(pdf: canvas.Canvas, page: PageLayout, page_size: PageSize) -> None:
  page_w, page_h = PAGE_SIZES[page_size]
  if page.width > page.height:
    page_w, page_h = page_h, page_w  # landscape image → landscape page
  pdf.setPageSize((page_w, page_h))

  scale = min((page_w - 2 * PAGE_MARGIN_PT) / page.width, (page_h - 2 * PAGE_MARGIN_PT) / page.height)
  offset_x = (page_w - page.width * scale) / 2

  def to_pt(x: float, y: float) -> tuple[float, float]:
    return offset_x + x * scale, page_h - PAGE_MARGIN_PT - y * scale

  def fill(shape: Shape, min_size: float = 0) -> None:
    x0, y0 = to_pt(shape.x0, shape.y1)
    x1, y1 = to_pt(shape.x1, shape.y0)
    pdf.setFillColorRGB(*shape.color)
    pdf.rect(x0, y0, max(x1 - x0, min_size), max(y1 - y0, min_size), stroke=0, fill=1)

  # Shaded areas first, then lines, then text on top
  for region in sorted(page.regions, key=lambda r: -(r.x1 - r.x0) * (r.y1 - r.y0)):
    fill(region)  # larger areas first, so smaller ones inside them stay visible
  for rule in page.rules:
    fill(rule, min_size=0.5)
  for line in page.lines:
    _draw_line(pdf, line, to_pt, scale)


def build_layout_pdf(pages: list[PageLayout], page_size: PageSize) -> bytes:
  """One PDF page per image; images without text are skipped."""
  buffer = io.BytesIO()
  pdf = canvas.Canvas(buffer, pagesize=PAGE_SIZES[page_size])
  pdf.setTitle("Extracted text")
  pdf.setCreator("Filekit")
  for page in pages:
    if page.lines:
      _draw_page(pdf, page, page_size)
      pdf.showPage()
  pdf.save()
  return buffer.getvalue()
