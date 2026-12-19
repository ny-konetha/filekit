from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.office_convert import ConverterMissing, OfficeConvertError, word_to_pdf
from filekit_common import read_upload

router = APIRouter(prefix="/word", tags=["word"])

PDF_TYPE = "application/pdf"
# Browsers go by what's installed: without Word, some send no type at all. What
# the file really is gets checked in word_to_pdf.
WORD_TYPES = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/octet-stream",
    "",
}


@router.post(
    "/to-pdf",
    response_class=Response,
    responses={200: {"content": {PDF_TYPE: {}}, "description": "The document as a PDF"}},
)
async def to_pdf(file: Annotated[UploadFile, File()]):
  """Convert a Word document (.docx or .doc) to PDF."""
  data = await read_upload(file, WORD_TYPES, "a Word file")
  try:
    pdf = await run_in_threadpool(word_to_pdf, data)
  except OfficeConvertError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  except ConverterMissing as exc:
    raise HTTPException(status_code=503, detail=str(exc)) from exc
  return Response(
      content=pdf,
      media_type=PDF_TYPE,
      headers={"Content-Disposition": 'attachment; filename="document.pdf"'},
  )
