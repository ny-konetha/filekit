from typing import Annotated

from fastapi import APIRouter, File, Response, UploadFile

from app.pdf_response import PDF_RESPONSES, convert_document_upload

router = APIRouter(prefix="/document", tags=["document"])

OPENDOCUMENT = "application/vnd.oasis.opendocument"
DOCUMENT_TYPES = {
    f"{OPENDOCUMENT}.text", f"{OPENDOCUMENT}.text-template",
    f"{OPENDOCUMENT}.spreadsheet", f"{OPENDOCUMENT}.spreadsheet-template",
    f"{OPENDOCUMENT}.presentation", f"{OPENDOCUMENT}.presentation-template",
    "application/rtf", "text/rtf",
    "application/vnd.apple.pages", "application/x-iwork-pages-sffpages",
    "application/vnd.apple.numbers", "application/x-iwork-numbers-sffnumbers",
    # To say that Keynote can't be converted yet, rather than "Expected ..."
    "application/vnd.apple.keynote", "application/x-iwork-keynote-sffkey",
    # Pages, Numbers and OpenDocument files are ZIP files inside
    "application/zip", "application/x-zip-compressed",
}


@router.post("/to-pdf", response_class=Response, responses=PDF_RESPONSES)
async def to_pdf(file: Annotated[UploadFile, File()]):
  """Convert an OpenDocument file (.odt, .ods, .odp), an RTF document, or a Pages or
  Numbers file to PDF. What it is comes from its contents; the file name's extension
  only tells Pages from Numbers when they don't."""
  return await convert_document_upload(file, DOCUMENT_TYPES, "an OpenDocument, RTF, Pages or Numbers file")
