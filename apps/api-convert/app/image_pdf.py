import logging
from enum import StrEnum

import img2pdf

# img2pdf logs a warning for every image with transparency; that's expected here.
logging.getLogger("img2pdf").setLevel(logging.ERROR)

MAX_IMAGES = 30
# Margin around the image on fixed-size pages (0.5 inch)
MARGIN_PT = 36


class PageSize(StrEnum):
  FIT = "fit"  # page is exactly the size of each image
  A4 = "a4"
  LETTER = "letter"


PAGE_DIMENSIONS_PT = {
    PageSize.A4: (img2pdf.mm_to_pt(210), img2pdf.mm_to_pt(297)),
    PageSize.LETTER: (img2pdf.in_to_pt(8.5), img2pdf.in_to_pt(11)),
}


class ImagePdfError(ValueError):
  """An image can't be converted."""


def images_to_pdf(images: list[tuple[str, bytes]], page_size: PageSize) -> bytes:
  """Combine images into one PDF, one page per image, in the given order.

  JPEGs are embedded without re-encoding; other formats are stored losslessly.
  EXIF rotation is applied. On A4/Letter, each image is scaled to fit inside a
  margin and the page turns landscape for landscape images.
  """
  if page_size is PageSize.FIT:
    layout = img2pdf.default_layout_fun
  else:
    layout = img2pdf.get_layout_fun(
        PAGE_DIMENSIONS_PT[page_size],
        border=(MARGIN_PT, MARGIN_PT),
        fit=img2pdf.FitMode.into,
        auto_orient=True,
    )

  def convert(data):
    return img2pdf.convert(data, layout_fun=layout, rotation=img2pdf.Rotation.ifvalid)

  try:
    return convert([data for _, data in images])
  except Exception as exc:
    # Find the image that failed so the error can name it
    for name, data in images:
      try:
        convert(data)
      except Exception as inner:
        raise ImagePdfError(f"Could not read image '{name}'") from inner
    raise ImagePdfError("Could not create the PDF") from exc
