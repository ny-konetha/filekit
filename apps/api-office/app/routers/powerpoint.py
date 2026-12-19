from typing import Annotated

from fastapi import APIRouter, File, Response, UploadFile

from app.office_convert import POWERPOINT
from app.pdf_response import PDF_RESPONSES, convert_upload

router = APIRouter(prefix="/powerpoint", tags=["powerpoint"])

POWERPOINT_TYPES = {
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
    "application/vnd.ms-powerpoint",
}


@router.post("/to-pdf", response_class=Response, responses=PDF_RESPONSES)
async def to_pdf(file: Annotated[UploadFile, File()]):
  """Convert a presentation (.pptx, .ppt, .ppsx or .pps) to PDF, one page per slide."""
  return await convert_upload(file, POWERPOINT, POWERPOINT_TYPES, "a PowerPoint file")
