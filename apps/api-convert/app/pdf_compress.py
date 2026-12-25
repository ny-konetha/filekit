"""Make PDFs smaller.

Most of a large PDF is usually images (scans, photos). Those are shrunk to a
target resolution and saved again as JPEG. Then the whole file is rewritten
losslessly: streams recompressed at the highest level, small objects packed
into object streams, unused objects dropped.

Images that could be damaged by JPEG are left alone: stencil masks, colour-key
masks, 1-bit images (already compact as CCITT/JBIG2) and unusual decode arrays.
Text, vector graphics and fonts are never changed.

The resolution of an image is measured against the largest page, assuming the
image fills it. Images placed smaller are therefore never shrunk below the
target, only possibly a bit less than they could be.

With a target size (e.g. 100 KB for an upload form), the file is compressed at
gentler and stronger settings until the gentlest one that fits is found. If
even the strongest doesn't fit, the smallest result is returned and the caller
compares its size with the target.
"""

import io
import time
from dataclasses import dataclass
from enum import StrEnum

import pikepdf
from PIL import Image

from app.pdf_tools import MAX_RESULT_BYTES, PdfToolError

pikepdf.settings.set_flate_compression_level(9)


class CompressLevel(StrEnum):
  LOSSLESS = "lossless"  # no image changes: same quality, smaller structure
  RECOMMENDED = "recommended"  # 150 DPI, JPEG quality 70: fine on screen and for most printing
  STRONG = "strong"  # 96 DPI, JPEG quality 50: smallest, for email and the web


@dataclass(frozen=True)
class ImageSettings:
  dpi: int
  quality: int


IMAGE_SETTINGS = {
    CompressLevel.RECOMMENDED: ImageSettings(dpi=150, quality=70),
    CompressLevel.STRONG: ImageSettings(dpi=96, quality=50),
}

# Gentlest first. Below about 50 DPI small text gets hard to read, so 40 is the floor.
TARGET_LADDER = [
    ImageSettings(dpi=300, quality=85),  # for targets just under the original size
    ImageSettings(dpi=200, quality=80),
    ImageSettings(dpi=150, quality=70),
    ImageSettings(dpi=120, quality=60),
    ImageSettings(dpi=96, quality=50),
    ImageSettings(dpi=80, quality=45),
    ImageSettings(dpi=72, quality=40),
    ImageSettings(dpi=60, quality=35),
    ImageSettings(dpi=50, quality=30),
    ImageSettings(dpi=40, quality=25),
]
MIN_TARGET_BYTES = 10 * 1024
MAX_TARGET_BYTES = 50 * 1024 * 1024

MIN_IMAGE_BYTES = 20 * 1024  # smaller images aren't worth re-encoding
MIN_IMAGE_BYTES_TARGET = 4 * 1024  # ...unless every kilobyte counts
MIN_SAVING = 0.9  # keep a new image only if it's at least 10% smaller
TIME_BUDGET_S = 20  # stay under the Lambda / CloudFront timeout: leave the rest of the images as they are


@dataclass
class CompressResult:
  data: bytes
  images_compressed: int
  unchanged: bool = False  # nothing could be saved: data is the original file
  reached: bool | None = None  # with a target size: whether data fits it


def _open(data: bytes) -> pikepdf.Pdf:
  try:
    return pikepdf.open(io.BytesIO(data))
  except pikepdf.PasswordError as exc:
    raise PdfToolError("This PDF is password-protected. Remove the password and try again.") from exc
  except Exception as exc:
    raise PdfToolError("Could not read this PDF. Is it a valid PDF?") from exc


def _odd_decode(image: pikepdf.Stream, filters: list[str]) -> bool:
  """A /Decode array that re-maps colours, which Pillow wouldn't apply.

  The exception: CMYK JPEGs from Adobe software are stored inverted, with an
  inverting /Decode. Pillow undoes that inversion itself when it reads them.
  """
  if "/Decode" not in image:
    return False
  values = [float(v) for v in image.Decode]
  pairs = len(values) // 2
  if values == [0.0, 1.0] * pairs:
    return False
  inverted = values == [1.0, 0.0] * pairs
  return not (inverted and pairs == 4 and filters == ["/DCTDecode"])


def _skip(image: pikepdf.Stream, min_bytes: int) -> bool:
  """Images JPEG would damage, or that aren't worth it."""
  if image.get("/ImageMask", False) or "/Mask" in image:
    return True
  if int(image.get("/BitsPerComponent", 8)) < 8:
    return True
  filters = image.get("/Filter")
  names = [str(f) for f in filters] if isinstance(filters, pikepdf.Array) else [str(filters)] if filters else []
  if any(name in ("/JBIG2Decode", "/CCITTFaxDecode", "/JPXDecode") for name in names):
    return True
  if _odd_decode(image, names):
    return True
  return len(image.read_raw_bytes()) < min_bytes


def _largest_page_inches(pdf: pikepdf.Pdf) -> tuple[float, float]:
  width = height = 1.0
  for page in pdf.pages:
    box = [float(v) for v in page.mediabox]
    w, h = abs(box[2] - box[0]) / 72, abs(box[3] - box[1]) / 72
    width, height = max(width, w, h), max(height, min(w, h))
  return width, height


def _recompress(image: pikepdf.Stream, page_inches: tuple[float, float], settings: ImageSettings) -> bool:
  """Shrink and re-encode one image in place. Returns whether it was replaced."""
  try:
    picture = pikepdf.PdfImage(image).as_pil_image()
  except Exception:  # noqa: BLE001 - one odd image must not fail the whole PDF
    return False  # a colour space or encoding Pillow can't handle: keep it

  if picture.mode not in ("RGB", "L"):
    picture = picture.convert("L" if picture.mode in ("1", "LA", "I", "I;16") else "RGB")

  # Fit within the page at the target DPI, whichever way round the image is
  page_w, page_h = page_inches  # long side, short side
  if picture.width < picture.height:
    page_w, page_h = page_h, page_w
  scale = min(1.0, page_w * settings.dpi / picture.width, page_h * settings.dpi / picture.height)
  if scale < 1:
    size = (max(1, round(picture.width * scale)), max(1, round(picture.height * scale)))
    picture = picture.resize(size, Image.Resampling.LANCZOS)

  buffer = io.BytesIO()
  picture.save(buffer, "JPEG", quality=settings.quality, optimize=True, progressive=True)
  new = buffer.getvalue()
  if len(new) >= MIN_SAVING * len(image.read_raw_bytes()):
    return False

  image.write(new, filter=pikepdf.Name.DCTDecode)
  image.Width, image.Height = picture.width, picture.height
  image.ColorSpace = pikepdf.Name.DeviceGray if picture.mode == "L" else pikepdf.Name.DeviceRGB
  image.BitsPerComponent = 8
  for key in ("/Decode", "/DecodeParms", "/Intent"):
    if key in image:
      del image[key]
  return True


def _is_image(obj) -> bool:
  return isinstance(obj, pikepdf.Stream) and obj.get("/Subtype") == pikepdf.Name.Image


def _compress_images(pdf: pikepdf.Pdf, settings: ImageSettings, min_bytes: int, deadline: float) -> int:
  """Every image in the file: on pages, in forms and patterns, each once."""
  images = [obj for obj in pdf.objects if _is_image(obj)]
  # Soft masks (transparency) are images too, but must stay exact
  masks = {image.SMask.objgen for image in images if "/SMask" in image}
  inches = _largest_page_inches(pdf)
  count = 0
  for image in images:
    if time.monotonic() > deadline:
      break  # the rest stay as they are
    if image.objgen in masks or _skip(image, min_bytes):
      continue
    if _recompress(image, inches, settings):
      count += 1
  return count


def _rewrite(data: bytes, settings: ImageSettings | None, min_bytes: int, deadline: float) -> tuple[bytes, int]:
  """The PDF saved again, with its images shrunk to `settings` (None: lossless)."""
  with _open(data) as pdf:
    images = _compress_images(pdf, settings, min_bytes, deadline) if settings else 0
    pdf.remove_unreferenced_resources()
    buffer = io.BytesIO()
    try:
      pdf.save(
          buffer,
          compress_streams=True,
          recompress_flate=True,
          object_stream_mode=pikepdf.ObjectStreamMode.generate,
      )
    except Exception as exc:
      raise PdfToolError("Could not compress this PDF") from exc
  return buffer.getvalue(), images


def _too_large(result: bytes, hint: str) -> None:
  if len(result) > MAX_RESULT_BYTES:
    size = len(result) / 1024 / 1024
    raise PdfToolError(f"The compressed PDF is still too large to download ({size:.1f} MB). {hint}.")


def compress_pdf(data: bytes, level: CompressLevel) -> CompressResult:
  deadline = time.monotonic() + TIME_BUDGET_S
  result, images = _rewrite(data, IMAGE_SETTINGS.get(level), MIN_IMAGE_BYTES, deadline)
  if len(result) >= len(data):
    # Nothing to gain: give back the original rather than a bigger file
    return CompressResult(data, 0, unchanged=True)
  _too_large(result, "Split the PDF first" if level is CompressLevel.STRONG else "Try the Strong level")
  return CompressResult(result, images)


def compress_to_size(data: bytes, target_bytes: int) -> CompressResult:
  """The best-looking version that fits in `target_bytes`, or else the smallest one.

  Lossless first, then the strongest setting (if even that is too big, nothing
  will fit), then a binary search for the gentlest setting that still fits.
  Every try starts again from the original, within one time budget.
  """
  deadline = time.monotonic() + TIME_BUDGET_S

  def attempt(settings: ImageSettings | None) -> bytes:
    return _rewrite(data, settings, MIN_IMAGE_BYTES_TARGET, deadline)[0]

  def done(result: bytes, reached: bool) -> CompressResult:
    if result is not data:
      _too_large(result, "Split the PDF first")
    return CompressResult(result, 0, unchanged=result is data, reached=reached)

  smallest = min(data, attempt(None), key=len)
  if len(smallest) <= target_bytes:
    return done(smallest, True)

  strongest = attempt(TARGET_LADDER[-1])
  smallest = min(smallest, strongest, key=len)
  if len(strongest) > target_bytes:
    return done(smallest, False)

  best, low, high = strongest, 0, len(TARGET_LADDER) - 2
  while low <= high and time.monotonic() < deadline:
    middle = (low + high) // 2
    result = attempt(TARGET_LADDER[middle])
    if len(result) <= target_bytes:
      best, high = result, middle - 1
    else:
      low = middle + 1
  return done(best, True)
