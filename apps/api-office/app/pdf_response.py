from fastapi import HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.office_convert import ConverterMissing, Format, OfficeConvertError, to_pdf
from filekit_common import read_upload

PDF_TYPE = "application/pdf"
PDF_RESPONSES = {200: {"content": {PDF_TYPE: {}}, "description": "The document as a PDF"}}
# Browsers go by what's installed: without Office, some send no type at all. What
# the file really is gets checked in to_pdf.
UNKNOWN_TYPES = {"application/octet-stream", ""}


async def convert_upload(
    file: UploadFile, kind: Format, types: set[str], expected: str, fit_columns: bool = False,
) -> Response:
  data = await read_upload(file, types | UNKNOWN_TYPES, expected)
  try:
    pdf = await run_in_threadpool(to_pdf, data, kind, fit_columns)
  except OfficeConvertError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  except ConverterMissing as exc:
    raise HTTPException(status_code=503, detail=str(exc)) from exc
  return Response(
      content=pdf,
      media_type=PDF_TYPE,
      headers={"Content-Disposition": 'attachment; filename="document.pdf"'},
  )
