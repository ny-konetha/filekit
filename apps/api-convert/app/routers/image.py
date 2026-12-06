from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.image_pdf import MAX_IMAGES, ImagePdfError, PageSize, images_to_pdf
from filekit_common import read_upload

router = APIRouter(prefix="/image", tags=["image"])

IMAGE_TYPES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/bmp",
    "image/tiff",
    "image/gif",
    "application/octet-stream",
}


@router.post(
    "/to-pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The PDF file"}},
)
async def to_pdf(
    files: Annotated[list[UploadFile], File(description="Images, in page order")],
    page_size: Annotated[PageSize, Form()] = PageSize.FIT,
):
  """Combine one or more images into a single PDF, one page per image."""
  if len(files) > MAX_IMAGES:
    raise HTTPException(status_code=400, detail=f"Too many images; the maximum is {MAX_IMAGES}")

  images = [(file.filename or "image", await read_upload(file, IMAGE_TYPES, "image files")) for file in files]

  try:
    pdf = await run_in_threadpool(images_to_pdf, images, page_size)
  except ImagePdfError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc

  return Response(
      content=pdf,
      media_type="application/pdf",
      headers={"Content-Disposition": 'attachment; filename="images.pdf"'},
  )
