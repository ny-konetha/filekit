"""Fonts and page sizes shared by the PDF builders."""

import re
from enum import StrEnum

from reportlab.lib.pagesizes import A4, LETTER
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont

from app.khmer import KHMER_BOLD_FONT, KHMER_FONT, has_glyph, has_khmer, is_khmer, shape

# Built-in Adobe CJK font: covers Chinese plus Greek, Cyrillic and many symbols,
# with no font files to ship. Helvetica covers Latin (cp1252) text.
LATIN_FONT = "Helvetica"
LATIN_BOLD_FONT = "Helvetica-Bold"
CID_FONT = "STSong-Light"
pdfmetrics.registerFont(UnicodeCIDFont(CID_FONT))
BOLD_FONTS = {LATIN_FONT: LATIN_BOLD_FONT, KHMER_FONT: KHMER_BOLD_FONT}
KHMER_FONTS = (KHMER_FONT, KHMER_BOLD_FONT)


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


def _font_for(ch: str) -> str:
  if is_khmer(ch):
    return KHMER_FONT
  try:
    ch.encode("cp1252")
    return LATIN_FONT
  except UnicodeEncodeError:
    return CID_FONT


def font_runs(text: str) -> list[tuple[str, str]]:
  """Split text into (font name, chunk) runs: Helvetica where it has the glyphs, else the Khmer or the CJK font."""
  runs: list[tuple[str, str]] = []
  for word in re.findall(r"\s+|\S+", text):
    # A word with Khmer stays whole, with its punctuation and the space after it: PDF
    # viewers guess spaces where the font changes ("០១២ /២៤"), which is then copied
    khmer = has_khmer(word) or (word.isspace() and runs and runs[-1][0] == KHMER_FONT)
    for ch in word:
      font = KHMER_FONT if khmer and has_glyph(ch) else _font_for(ch)
      if runs and runs[-1][0] == font:
        runs[-1] = (font, runs[-1][1] + ch)
      else:
        runs.append((font, ch))
  return runs


def run_width(text: str, font: str, size: float) -> float:
  return shape(text, font).width * size if font in KHMER_FONTS else pdfmetrics.stringWidth(text, font, size)
