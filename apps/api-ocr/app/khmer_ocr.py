"""Read Khmer (and English) text: RapidOCR finds the lines, anaksor-ocr's recogniser reads them."""

import os
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image

from app.khmer import clusters
from app.ocr import engine

MODEL = Path(__file__).parent.parent / "models" / "anaksor-khmer-rec-v4.onnx"  # see get_model.py
# The model's classes, in order: nothing, then these characters (khmer_dict_v3.txt), then a space
CHARACTERS = (
    [chr(c) for c in (*range(0x1780, 0x17A3), *range(0x17A5, 0x17B4), *range(0x17B6, 0x17D4))]
    + [chr(c) for c in (0x17D4, 0x17D5, 0x17D6, 0x17D7, 0x17D9, 0x17DA, 0x17DB, 0x17DC, 0x17DD)]
    + [chr(c) for c in range(0x17E0, 0x17EA)]
    + [chr(c) for c in range(0x21, 0x7F)]
    + list("«»°×÷–—•€£¥©®±§№→✓")
)
CLASSES = ["", *CHARACTERS, " "]

HEIGHT = 48
SHORT_SIZES = [(64, 64), (96, 48), (144, 48), (192, 48)]  # for lines 1–4 times as wide as high
MAX_RATIO = 20  # wider lines are read in overlapping parts
OVERLAP = 3  # line heights
# The model was trained on lines with some space around them (× line height)
PAD_X, PAD_Y = 0.10, 0.16
FRAGMENT = 0.6  # boxes lower than this (× the height of the line they touch) are pieces of it
MIN_SCORE = 0.5  # below this it's not text, or not readable


@lru_cache(maxsize=1)
def _session() -> ort.InferenceSession:
  # Loaded on first use: only Khmer needs it
  options = ort.SessionOptions()
  options.enable_cpu_mem_arena = False
  options.intra_op_num_threads = min(os.cpu_count() or 1, 8)
  return ort.InferenceSession(str(MODEL), options, providers=["CPUExecutionProvider"])


def _crop(rgb: np.ndarray, quad: np.ndarray) -> np.ndarray:
  """The line, levelled, with the space around it the model expects."""
  right, down = quad[1] - quad[0], quad[3] - quad[0]
  width, height = float(np.hypot(*right)), float(np.hypot(*down))
  dx, dy = right / width * PAD_X * height, down / height * PAD_Y * height
  corners = np.float32([quad[0] - dx - dy, quad[1] + dx - dy, quad[2] + dx + dy, quad[3] - dx + dy])
  w, h = round(width + 2 * PAD_X * height), round(height * (1 + 2 * PAD_Y))
  matrix = cv2.getPerspectiveTransform(corners, np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
  return cv2.warpPerspective(rgb, matrix, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def _read_part(crop: np.ndarray) -> list[tuple[str, float, float]]:
  """(character, x in pixels, confidence) along a line that isn't too long."""
  height, width = crop.shape[:2]
  ratio = min(max(1, round(width / height)), MAX_RATIO)
  size = SHORT_SIZES[ratio - 1] if ratio <= len(SHORT_SIZES) else (HEIGHT * ratio, HEIGHT)
  pixels = np.asarray(Image.fromarray(crop).resize(size, Image.BICUBIC), np.float32) / 127.5 - 1
  session = _session()
  columns = session.run(None, {session.get_inputs()[0].name: pixels.transpose(2, 0, 1)[None]})[0][0]
  best = columns.argmax(axis=1)
  # One character per run of columns with the same answer; 0 is "no character"
  starts = np.flatnonzero(np.diff(best, prepend=-1))
  ends = np.append(starts[1:], len(best))
  return [
      (CLASSES[best[a]], (a + b) / 2 / len(best) * width, float(columns[a:b, best[a]].max()))
      for a, b in zip(starts, ends) if best[a]
  ]


def _quietest_column(crop: np.ndarray, a: float, b: float) -> int:
  """The column between a and b with the least ink: the best place to join two parts."""
  gray = cv2.cvtColor(crop[:, int(a):int(b)], cv2.COLOR_RGB2GRAY).astype(int)
  return int(a) + int(np.argmin(np.abs(gray - np.median(gray)).sum(axis=0)))


def _read_line(crop: np.ndarray) -> list[tuple[str, float, float]]:
  height, width = crop.shape[:2]
  if width <= MAX_RATIO * height:
    return _read_part(crop)
  overlap, longest = OVERLAP * height, MAX_RATIO * height
  count = int(np.ceil((width - overlap) / (longest - overlap)))
  step = (width - overlap) / count
  kept, start = [], 0
  for i in range(count):
    x0, x1 = round(i * step), min(round((i + 1) * step + overlap), width)
    # Change over in the middle of the overlap, where both parts see the letters whole
    end = _quietest_column(crop, x1 - 2 * overlap / 3, x1 - overlap / 3) if i + 1 < count else width + 1
    chars = [(ch, x0 + x, score) for ch, x, score in _read_part(crop[:, x0:x1])]
    index = 0
    for cluster in clusters("".join(ch for ch, _, _ in chars)):
      if start <= chars[index][1] < end:  # a cluster goes where its first letter is
        kept += chars[index:index + len(cluster)]
      index += len(cluster)
    start = end
  return kept


def _cut_spaces(crop: np.ndarray, chars: list[tuple[str, float, float]]) -> list[tuple[str, float, float]]:
  """Move each space to the middle of the blank between its letters (the model's position is rough)."""
  gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY).astype(np.float32)
  ink = np.abs(gray - np.median(gray)).sum(axis=0)
  ink = np.convolve(ink, np.ones(window := max(3, crop.shape[0] // 8)) / window, mode="same")
  cut = list(chars)
  for i in range(1, len(chars) - 1):
    if chars[i][0] == " " and (b := int(chars[i + 1][1])) > (a := int(chars[i - 1][1])):
      cut[i] = (" ", float(a + np.argmin(ink[a:b + 1])), chars[i][2])
  return cut


def _words(chars: list[tuple[str, float, float]], left: float, right: float) -> list[dict]:
  """The words between spaces, each with its x extent in the image: from space to space."""
  words, start, text = [], left, ""
  for ch, x, _ in [*chars, (" ", right - left, 1.0)]:
    if ch != " ":
      text += ch
      continue
    if text:
      words.append({"text": text, "x0": start, "x1": left + x})
    start, text = left + x, ""
  return words


def _is_fragment(quad: np.ndarray, quads: list[np.ndarray]) -> bool:
  """Is this box a piece of a line that has its own box: a subscript, or a mark above it?"""
  x, (top, bottom) = quad[:, 0].mean(), (quad[:, 1].min(), quad[:, 1].max())
  for other in quads:
    y0, y1 = other[:, 1].min(), other[:, 1].max()
    height = y1 - y0
    if bottom - top > FRAGMENT * height or not other[:, 0].min() <= x <= other[:, 0].max():
      continue
    if top < y1 + PAD_Y * height and bottom > y0 - PAD_Y * height:
      return True
  return False


def read_quad(rgb: np.ndarray, quad: np.ndarray) -> tuple[str, float]:
  """The text of one line, and how sure the model is of it (0 when there's no text)."""
  if min(np.hypot(*(quad[1] - quad[0])), np.hypot(*(quad[3] - quad[0]))) < 4:
    return "", 0.0
  chars = _read_line(_crop(rgb, quad))
  return "".join(ch for ch, _, _ in chars), float(np.mean([score for *_, score in chars])) if chars else 0.0


def run_khmer_ocr(image: Image.Image) -> list[dict]:
  """The same result as app.ocr.run_ocr(image, words=True), for Khmer and English."""
  rgb = np.asarray(image.convert("RGB"))
  boxes, _ = engine(rgb[..., ::-1], use_cls=False, use_rec=False)
  quads = [np.float32(box) for box in (boxes if boxes is not None else [])]
  lines = []
  for quad in quads:
    if min(np.hypot(*(quad[1] - quad[0])), np.hypot(*(quad[3] - quad[0]))) < 4 or _is_fragment(quad, quads):
      continue
    crop = _crop(rgb, quad)
    chars = _cut_spaces(crop, _read_line(crop))
    while chars and chars[0][0] == " ":
      chars.pop(0)
    while chars and chars[-1][0] == " ":
      chars.pop()
    if not chars or (score := float(np.mean([c[2] for c in chars]))) < MIN_SCORE:
      continue
    # Vowels above and subscripts below reach out of the box: include them when measuring
    down = (quad[3] - quad[0]) * PAD_Y
    quad = [quad[0] - down, quad[1] - down, quad[2] + down, quad[3] + down]
    left = min(float(quad[0][0]), float(quad[3][0]))
    right = max(float(quad[1][0]), float(quad[2][0]))
    pad = PAD_X * float(np.hypot(*(down / PAD_Y)))
    words = _words([(ch, x - pad, s) for ch, x, s in chars], left, right)
    lines.append({
        "text": " ".join(word["text"] for word in words),
        "confidence": round(score, 4),
        "bbox": [[int(x), int(y)] for x, y in quad],
        "words": words,
    })
  return lines
