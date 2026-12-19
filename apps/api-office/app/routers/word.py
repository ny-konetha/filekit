from typing import Annotated

from fastapi import APIRouter, File, Response, UploadFile

from app.office_convert import WORD
from app.pdf_response import PDF_RESPONSES, convert_upload

router = APIRouter(prefix="/word", tags=["word"])

WORD_TYPES = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
}


@router.post("/to-pdf", response_class=Response, responses=PDF_RESPONSES)
async def to_pdf(file: Annotated[UploadFile, File()]):
  """Convert a Word document (.docx or .doc) to PDF."""
  return await convert_upload(file, WORD, WORD_TYPES, "a Word file")
