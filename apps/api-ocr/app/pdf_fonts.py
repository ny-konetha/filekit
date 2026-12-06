"""Fonts and page sizes shared by the PDF builders."""

from enum import StrEnum

from reportlab.lib.pagesizes import A4, LETTER
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont

# Built-in Adobe CJK font: covers Chinese plus Greek, Cyrillic and many symbols,
# with no font files to ship. Helvetica covers Latin (cp1252) text.
LATIN_FONT = "Helvetica"
LATIN_BOLD_FONT = "Helvetica-Bold"
CID_FONT = "STSong-Light"
pdfmetrics.registerFont(UnicodeCIDFont(CID_FONT))


class PageSize(StrEnum):
  A4 = "a4"
  LETTER = "letter"


PAGE_SIZES = {PageSize.A4: A4, PageSize.LETTER: LETTER}


def is_cjk(ch: str) -> bool:
  code = ord(ch)
  return (
      0x2E80 <= code <= 0x9FFF
      or 0xF900 <= code <= 0xFAFF
      or 0xFF00 <= code <= 0xFFEF
      or 0x20000 <= code <= 0x2FA1F
  )


def font_runs(text: str) -> list[tuple[str, str]]:
  """Split text into (font name, chunk) runs: Helvetica where it has the glyphs, else the CJK font."""
  runs: list[tuple[str, str]] = []
  for ch in text:
    try:
      ch.encode("cp1252")
      font = LATIN_FONT
    except UnicodeEncodeError:
      font = CID_FONT
    if runs and runs[-1][0] == font:
      runs[-1] = (font, runs[-1][1] + ch)
    else:
      runs.append((font, ch))
  return runs
