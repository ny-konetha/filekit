from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Response, UploadFile

from app.office_convert import EXCEL
from app.pdf_response import PDF_RESPONSES, convert_upload

router = APIRouter(prefix="/excel", tags=["excel"])

EXCEL_TYPES = {
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel.sheet.macroenabled.12",
    "application/vnd.ms-excel.sheet.macroEnabled.12",
    "application/vnd.ms-excel",
}


@router.post("/to-pdf", response_class=Response, responses=PDF_RESPONSES)
async def to_pdf(
    file: Annotated[UploadFile, File()],
    layout: Annotated[Literal["fit", "original"], Form()] = "fit",
):
  """Convert an Excel workbook (.xlsx, .xlsm or .xls) to PDF.

  `layout`: "fit" makes all columns of a sheet fit on the page, turning it sideways
  for wide ones; "original" uses the print settings in the file.
  """
  return await convert_upload(file, EXCEL, EXCEL_TYPES, "an Excel file", fit_columns=layout == "fit")
