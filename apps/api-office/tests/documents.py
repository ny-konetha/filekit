"""Small Word files, written part by part so that they can be wrong in chosen ways."""

import io
import zipfile

DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NAMESPACES = (
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    f'xmlns:r="{RELATIONS}"'
)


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


def make_docx(body: str = "", relations: str = "", extra: dict[str, bytes] | None = None, main_type: str = f"{DOCX_TYPE}.main+xml") -> bytes:
  package = "http://schemas.openxmlformats.org/package/2006"
  parts = {
      "[Content_Types].xml": (
          f'<Types xmlns="{package}/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="xml" ContentType="application/xml"/>'
          '<Default Extension="html" ContentType="text/html"/>'
          f'<Override PartName="/word/document.xml" ContentType="{main_type}"/></Types>'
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
