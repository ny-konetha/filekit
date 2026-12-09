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

MIN_IMAGE_BYTES = 20 * 1024  # smaller images aren't worth re-encoding
MIN_SAVING = 0.9  # keep a new image only if it's at least 10% smaller
TIME_BUDGET_S = 20  # stay under the Lambda / CloudFront timeout: leave the rest of the images as they are


@dataclass
class CompressResult:
  data: bytes
  images_compressed: int
  unchanged: bool = False  # nothing could be saved: data is the original file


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


def _skip(image: pikepdf.Stream) -> bool:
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
  return len(image.read_raw_bytes()) < MIN_IMAGE_BYTES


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


def _compress_images(pdf: pikepdf.Pdf, settings: ImageSettings) -> int:
  """Every image in the file: on pages, in forms and patterns, each once."""
  images = [obj for obj in pdf.objects if _is_image(obj)]
  # Soft masks (transparency) are images too, but must stay exact
  masks = {image.SMask.objgen for image in images if "/SMask" in image}
  inches = _largest_page_inches(pdf)
  count = 0
  deadline = time.monotonic() + TIME_BUDGET_S
  for image in images:
    if time.monotonic() > deadline:
      break  # the rest stay as they are
    if image.objgen in masks or _skip(image):
      continue
    if _recompress(image, inches, settings):
      count += 1
  return count


def compress_pdf(data: bytes, level: CompressLevel) -> CompressResult:
  with _open(data) as pdf:
    images = 0
    if level in IMAGE_SETTINGS:
      images = _compress_images(pdf, IMAGE_SETTINGS[level])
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

  result = buffer.getvalue()
  if len(result) >= len(data):
    # Nothing to gain: give back the original rather than a bigger file
    return CompressResult(data, 0, unchanged=True)
  if len(result) > MAX_RESULT_BYTES:
    size = len(result) / 1024 / 1024
    hint = "Split the PDF first" if level is CompressLevel.STRONG else "Try the Strong level"
    raise PdfToolError(f"The compressed PDF is still too large to download ({size:.1f} MB). {hint}.")
  return CompressResult(result, images)
