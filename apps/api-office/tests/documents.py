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
