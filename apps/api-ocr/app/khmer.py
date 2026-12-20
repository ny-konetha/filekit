"""Khmer text: telling it apart, splitting it into clusters, and shaping it for a PDF.

Khmer letters stack: subscripts go under their consonant and some vowels are drawn
before it. PDF fonts know nothing of that, so HarfBuzz picks and places each glyph.
"""

import re
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple

import uharfbuzz as hb
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.textobject import PDFTextObject

# Battambang, SIL Open Font License (fonts/Battambang-OFL.txt)
KHMER_FONT = "Battambang"
KHMER_BOLD_FONT = "Battambang-Bold"
_FOLDER = Path(__file__).parent / "fonts"
pdfmetrics.registerFont(TTFont(KHMER_FONT, _FOLDER / "Battambang-Regular.ttf"))
pdfmetrics.registerFont(TTFont(KHMER_BOLD_FONT, _FOLDER / "Battambang-Bold.ttf"))

# A letter with its subscripts (U+17D2 and a letter), vowels and signs: never split
_CLUSTER = re.compile(r"[\u1780-\u17b3](?:\u17d2[\u1780-\u17b3]|[\u17b4-\u17d1\u17d3\u17dd])*|.", re.DOTALL)


def is_khmer(ch: str) -> bool:
  return "\u1780" <= ch <= "\u17ff" or "\u19e0" <= ch <= "\u19ff"


def has_khmer(text: str) -> bool:
  return any(map(is_khmer, text))


def has_glyph(ch: str) -> bool:
  return ord(ch) in pdfmetrics.getFont(KHMER_FONT).face.charToGlyph


def clusters(text: str) -> list[str]:
  return _CLUSTER.findall(text)


class Glyph(NamedTuple):
  char: str  # the character the PDF font has this glyph under
  x: float  # position, in em
  y: float


class Shaped(NamedTuple):
  glyphs: list[Glyph]
  width: float  # em
  top: float  # ink above and below the baseline, em
  descender: float


@lru_cache(maxsize=4096)
def shape(text: str, font_name: str = KHMER_FONT) -> Shaped:
  font = pdfmetrics.getFont(font_name)
  hb_font = font.hbFont(1000)
  buffer = hb.Buffer()
  buffer.add_str(text)
  buffer.guess_segment_properties()
  hb.shape(hb_font, buffer)

  def em(units: float) -> float:
    return font.pdfScale(units) / 1000

  glyphs, x, top, bottom = [], 0.0, 0.0, 0.0
  for info, position in zip(buffer.glyph_infos, buffer.glyph_positions):
    chars = font.face.glyphToChar.get(info.codepoint)
    # Subscripts and ligatures have no character of their own: they get a private one
    code = chars[0] if chars else font.hbAddPrivate(hb_font.glyph_to_string(info.codepoint), info.codepoint, position.x_advance)
    y = em(position.y_offset)
    glyphs.append(Glyph(chr(code), x + em(position.x_offset), y))
    x += em(position.x_advance)
    if extents := hb_font.get_glyph_extents(info.codepoint):
      top = max(top, y + em(extents.y_bearing))
      bottom = min(bottom, y + em(extents.y_bearing + extents.height))
  return Shaped(glyphs, x, top, -bottom)


def draw_khmer(target: PDFTextObject, text: str, font_name: str, size: float, x: float, y: float = 0, h_scale: float = 1, space_after: bool = False) -> float:
  """Add shaped text to a text object at (x, y); returns its width.

  The glyphs are tagged with the text they stand for, so it's copied and searched
  as it was typed. `space_after` adds a space to that text only.
  """
  shaped = shape(text, font_name)
  target.setFont(font_name, size)
  target.setHorizScale(h_scale * 100)
  target.setCharSpace(0)
  target._code.append(f"/Span <</ActualText <FEFF{(text + ' ' * space_after).encode('utf-16-be').hex()}>>> BDC")
  for glyph in shaped.glyphs:
    target.setTextOrigin(x + glyph.x * size * h_scale, y + glyph.y * size)
    target.textOut(glyph.char)
  target._code.append("EMC")
  return shaped.width * size * h_scale
