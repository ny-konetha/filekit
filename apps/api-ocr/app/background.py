"""Find what a photo shows (people, animals, products) as a mask, to cut it out of its background."""

import io
import os
from functools import lru_cache
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

from app.ocr import load_image

MODEL = Path(__file__).parent.parent / "models" / "isnet-general-use.onnx"  # see get_model.py
INPUT_SIZE = 1024  # the model only takes squares of this size
# Below this, the model is nowhere sure that it sees a subject
MIN_CONFIDENCE = 0.5
# Parts of the mask fainter than this are dropped: they hold mostly background, which
# shows as a light halo around hair on a dark colour
EDGE = 0.35
# The page sends a reduced copy (2048 px at most); this keeps other uploads within Lambda's memory
MAX_MEGAPIXELS = 50


class ImageTooLarge(ValueError):
  pass


class NoSubject(ValueError):
  pass


@lru_cache(maxsize=1)
def _session() -> ort.InferenceSession:
  # Loaded on first use, so that the OCR tools don't start slower
  options = ort.SessionOptions()
  options.enable_cpu_mem_arena = False  # give the memory (~1 GB) back after each image
  options.intra_op_num_threads = min(os.cpu_count() or 1, 8)
  return ort.InferenceSession(str(MODEL), options, providers=["CPUExecutionProvider"])


def find_subject(image: Image.Image) -> Image.Image:
  """The subject's mask (mode L, the image's size): white to keep, black for background."""
  pixels = np.asarray(image.resize((INPUT_SIZE, INPUT_SIZE), Image.LANCZOS), np.float32) / 255 - 0.5
  session = _session()
  mask = session.run(None, {session.get_inputs()[0].name: pixels.transpose(2, 0, 1)[None]})[0].squeeze()
  low, high = float(mask.min()), float(mask.max())
  if high < MIN_CONFIDENCE:
    raise NoSubject
  mask = (mask - low) / max(high - low, 1e-6)
  mask = np.clip((mask - EDGE) / (1 - EDGE), 0, 1)
  return Image.fromarray((mask * 255).round().astype(np.uint8)).resize(image.size, Image.LANCZOS)


def subject_mask(data: bytes) -> bytes:
  """A PNG of the upload's size whose transparency is the mask: opaque on the subject."""
  with Image.open(io.BytesIO(data)) as header:  # reads the size, not the pixels
    if header.width * header.height > MAX_MEGAPIXELS * 1_000_000:
      raise ImageTooLarge
  mask = find_subject(load_image(data))
  output = io.BytesIO()
  Image.merge("LA", (Image.new("L", mask.size), mask)).save(output, "PNG")
  return output.getvalue()
