from fastapi import HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from collections.abc import Callable

from app.office_convert import ConverterMissing, Format, OfficeConvertError, document_to_pdf, to_pdf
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
  return await _pdf_response(lambda: to_pdf(data, kind, fit_columns))


async def convert_document_upload(file: UploadFile, types: set[str], expected: str) -> Response:
  data = await read_upload(file, types | UNKNOWN_TYPES, expected)
  return await _pdf_response(lambda: document_to_pdf(data, file.filename or ""))


async def _pdf_response(convert: Callable[[], bytes]) -> Response:
  try:
    pdf = await run_in_threadpool(convert)
  except OfficeConvertError as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc
  except ConverterMissing as exc:
    raise HTTPException(status_code=503, detail=str(exc)) from exc
  return Response(
      content=pdf,
      media_type=PDF_TYPE,
      headers={"Content-Disposition": 'attachment; filename="document.pdf"'},
  )
