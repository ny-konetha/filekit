"""Small Word and PowerPoint files. The Word ones are written part by part so that they
can be wrong in chosen ways."""

import io
import re
import zipfile
from collections.abc import Callable

import pypdfium2 as pdfium
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE
from pptx.util import Cm

DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NAMESPACES = (
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    f'xmlns:r="{RELATIONS}"'
)


def pdf_text(data: bytes) -> list[str]:
  pdf = pdfium.PdfDocument(data)
  return [page.get_textpage().get_text_range() for page in pdf]


# ---------- Word ----------

def paragraph(text: str) -> str:
  return f"<w:p><w:r><w:t>{text}</w:t></w:r></w:p>"


def field(code: str) -> str:
  """A field, with "cached" as its last result"""
  char = '<w:r><w:fldChar w:fldCharType="{}"/></w:r>'
  return (
      f"<w:p>{char.format('begin')}<w:r><w:instrText>{code}</w:instrText></w:r>"
      f"{char.format('separate')}<w:r><w:t>cached</w:t></w:r>{char.format('end')}</w:p>"
  )


def relation(kind: str, target: str, external: bool = False) -> str:
  mode = ' TargetMode="External"' if external else ""
  return f'<Relationship Id="rId9" Type="{RELATIONS}/{kind}" Target="{target}"{mode}/>'


def make_docx(
    body: str = "",
    relations: str = "",
    extra: dict[str, bytes] | None = None,
    main_type: str = f"{DOCX_TYPE}.main+xml",
    types: str = "",
) -> bytes:
  package = "http://schemas.openxmlformats.org/package/2006"
  parts = {
      "[Content_Types].xml": (
          f'<Types xmlns="{package}/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="xml" ContentType="application/xml"/>'
          '<Default Extension="html" ContentType="text/html"/>'
          f'<Override PartName="/word/document.xml" ContentType="{main_type}"/>{types}</Types>'
      ),
      "_rels/.rels": (
          f'<Relationships xmlns="{package}/relationships">'
          f'<Relationship Id="rId1" Type="{RELATIONS}/officeDocument" Target="word/document.xml"/></Relationships>'
      ),
      "word/document.xml": f"<w:document {NAMESPACES}><w:body>{body}</w:body></w:document>",
      "word/_rels/document.xml.rels": f'<Relationships xmlns="{package}/relationships">{relations}</Relationships>',
      **(extra or {}),
  }
  buffer = io.BytesIO()
  with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as file:
    for name, content in parts.items():
      file.writestr(name, content)
  return buffer.getvalue()


def chart_in_word() -> tuple[str, str, dict[str, bytes], str]:
  """A chart for make_docx: body, relations, parts and content types"""
  with zipfile.ZipFile(io.BytesIO(make_pptx(chart=True))) as package:
    name = next(name for name in package.namelist() if re.fullmatch(r"ppt/charts/chart\d*\.xml", name))
    chart = re.sub(rb"<c:externalData.*?</c:externalData>", b"", package.read(name), flags=re.DOTALL)
  drawing = "http://schemas.openxmlformats.org/drawingml/2006"
  body = (
      f'<w:p><w:r><w:drawing><wp:inline xmlns:wp="{drawing}/wordprocessingDrawing">'
      f'<wp:extent cx="5000000" cy="3000000"/><wp:docPr id="1" name="Chart"/><a:graphic xmlns:a="{drawing}/main">'
      f'<a:graphicData uri="{drawing}/chart"><c:chart xmlns:c="{drawing}/chart" r:id="rId9"/></a:graphicData>'
      "</a:graphic></wp:inline></w:drawing></w:r></w:p>"
  )
  types = '<Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>'
  return body, relation("chart", "charts/chart1.xml"), {"word/charts/chart1.xml": chart}, types


# ---------- PowerPoint ----------

def make_pptx(*slides: str, chart: bool = False, hidden: str = "", notes: str = "") -> bytes:
  """One slide for each text, then one with `chart`, then one that is `hidden`"""
  deck = Presentation()
  blank = deck.slide_layouts[6]

  def add_slide(text: str):
    slide = deck.slides.add_slide(blank)
    slide.shapes.add_textbox(Cm(2), Cm(1), Cm(20), Cm(2)).text_frame.text = text
    return slide

  for text in slides:
    slide = add_slide(text)
    if notes:
      slide.notes_slide.notes_text_frame.text = notes
  if chart:
    data = CategoryChartData()
    data.categories = ["Northern region", "South"]
    data.add_series("Sales", (3, 5))
    add_slide("Chart").shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Cm(2), Cm(4), Cm(20), Cm(12), data)
  if hidden:
    add_slide(hidden)._element.set("show", "0")
  buffer = io.BytesIO()
  deck.save(buffer)
  return buffer.getvalue()


def change_part(data: bytes, name: str, change: Callable[[str], str]) -> bytes:
  buffer = io.BytesIO()
  with zipfile.ZipFile(io.BytesIO(data)) as package, zipfile.ZipFile(buffer, "w") as copy:
    for part in package.namelist():
      content = package.read(part)
      copy.writestr(part, change(content.decode()).encode() if part == name else content)
  return buffer.getvalue()


# ---------- OpenDocument ----------

ODF = "urn:oasis:names:tc:opendocument:xmlns"
ODF_NAMESPACES = (
    f'xmlns:office="{ODF}:office:1.0" xmlns:text="{ODF}:text:1.0" xmlns:table="{ODF}:table:1.0" '
    f'xmlns:draw="{ODF}:drawing:1.0" xmlns:svg="{ODF}:svg-compatible:1.0" '
    f'xmlns:presentation="{ODF}:presentation:1.0" xmlns:script="{ODF}:script:1.0" '
    'xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"'
)
ODF_BODIES = {"text": "office:text", "spreadsheet": "office:spreadsheet", "presentation": "office:presentation"}


def make_odf(kind: str, body: str, scripts: str = "", extra: dict[str, str] | None = None, manifest: str = "") -> bytes:
  """An OpenDocument file: `kind` is text, spreadsheet or presentation"""
  media_type = f"application/vnd.oasis.opendocument.{kind}"
  element = ODF_BODIES[kind]
  entries = "".join(
      f'<manifest:file-entry manifest:full-path="{name}" manifest:media-type="text/xml"/>'
      for name in ["content.xml", *(extra or {})]
  )
  buffer = io.BytesIO()
  with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as file:
    file.writestr(zipfile.ZipInfo("mimetype"), media_type, compress_type=zipfile.ZIP_STORED)
    file.writestr(
        "content.xml",
        f'<?xml version="1.0" encoding="UTF-8"?><office:document-content {ODF_NAMESPACES}>'
        f"{scripts}<office:body><{element}>{body}</{element}></office:body></office:document-content>",
    )
    for name, content in (extra or {}).items():
      file.writestr(name, content)
    file.writestr(
        "META-INF/manifest.xml",
        f'<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="{ODF}:manifest:1.0" manifest:version="1.3">'
        f'<manifest:file-entry manifest:full-path="/" manifest:media-type="{media_type}"/>{entries}{manifest}</manifest:manifest>',
    )
  return buffer.getvalue()


def odf_text(*paragraphs: str) -> str:
  return "".join(f"<text:p>{text}</text:p>" for text in paragraphs)


def odf_cells(*cells: str) -> str:
  """One sheet with a row of cells: text, or formulas starting with ="""
  row = "".join(
      f'<table:table-cell table:formula="of:{cell}"/>' if cell.startswith("=")
      else f'<table:table-cell office:value-type="string"><text:p>{cell}</text:p></table:table-cell>'
      for cell in cells
  )
  return f'<table:table table:name="Sheet1"><table:table-row>{row}</table:table-row></table:table>'


def odf_slide(content: str) -> str:
  return f'<draw:page draw:name="page1">{content}</draw:page>'


def odf_text_box(text: str) -> str:
  return (
      '<draw:frame svg:x="2cm" svg:y="2cm" svg:width="20cm" svg:height="3cm">'
      f"<draw:text-box><text:p>{text}</text:p></draw:text-box></draw:frame>"
  )


def red_pixels(pdf: bytes) -> int:
  """How much of the PDF's first page is pure red"""
  page = pdfium.PdfDocument(pdf)[0].render().to_pil().convert("RGB")
  return dict((color, count) for count, color in page.getcolors(page.width * page.height)).get((255, 0, 0), 0)
