// Things the browser tools place on PDF pages (Sign PDF, Edit PDF): text,
// pictures and signatures, white-out, highlights and rectangles, drawn with
// pdf-lib. Positions are on the page as it is seen, so rotated and cropped
// pages work.

import type { PDFFont, PDFImage, StandardFonts } from 'pdf-lib'
import { msg, t } from '@/lib/i18n'
import { canvasOf, decodeImage, encodeImage } from '@/lib/imageProcess'
import { loadEditablePdf, PdfEditError, pageView, savePdf } from '@/lib/pdfEdit'

/** Top-left corner and size, in points, on the page as seen (y runs down from the top) */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Placed extends Box {
  id: number
  /** 1-based page number */
  page: number
}

export type TextFont = 'sans' | 'serif' | 'mono'

export interface TextItem extends Placed {
  kind: 'text'
  /** One or more lines; the font size follows from the box height */
  text: string
  font: TextFont
  bold: boolean
  color: string
}

export interface ImageItem extends Placed {
  kind: 'image'
  imageId: number
}

export type ShapeKind = 'whiteout' | 'highlight' | 'rect' | 'redact'

interface ShapeBase extends Placed {
  color: string
  /** Rectangles: the outline's width in points */
  strokeWidth: number
}

/** One type per kind, so checking `kind` narrows it */
export type ShapeItem = { [K in ShapeKind]: ShapeBase & { kind: K } }[ShapeKind]

export type OverlayItem = TextItem | ImageItem | ShapeItem

/** A picture or signature: PNG (may be transparent) or JPG */
export interface OverlayImage {
  id: number
  url: string
  blob: Blob
  /** Pixels */
  width: number
  height: number
}

let lastImageId = 0
export function nextImageId(): number {
  return ++lastImageId
}

// ---------- Layers ----------

// Things are stacked by kind, not by when they were added, so new text always
// sits on top of white-out, whatever order they were placed in.
const LAYERS: Record<OverlayItem['kind'], number> = { whiteout: 0, highlight: 1, image: 2, rect: 3, text: 4, redact: 5 }

export function byLayer<T extends OverlayItem>(items: T[]): T[] {
  return [...items].sort((a, b) => LAYERS[a.kind] - LAYERS[b.kind])
}

export const HIGHLIGHT_OPACITY = 0.4

// ---------- Text ----------

/** Line spacing, times the font size */
export const LINE_HEIGHT = 1.25
/** Where the baseline sits in a line, as a share of the line from its top */
export const BASELINE = 0.78
/** Text items are no narrower than this many font sizes, so an empty box can still be grabbed */
const MIN_TEXT_WIDTH = 2

const PDF_FONTS: Record<TextFont, [keyof typeof StandardFonts, keyof typeof StandardFonts]> = {
  sans: ['Helvetica', 'HelveticaBold'],
  serif: ['TimesRoman', 'TimesRomanBold'],
  mono: ['Courier', 'CourierBold'],
}

/** Fonts for the preview with the same letter widths as the PDF fonts */
export const CSS_FONTS: Record<TextFont, string> = {
  sans: 'Helvetica, Arial, sans-serif',
  serif: '"Times New Roman", Times, serif',
  mono: '"Courier New", Courier, monospace',
}

export const TEXT_CHARSET_ERROR = msg('Text can use English letters, numbers and common symbols. Characters from other languages can\'t be added as text yet.')

export function textLines(text: string): string[] {
  return text.split(/\r?\n/)
}

export function fontSize(item: Pick<TextItem, 'text' | 'height'>): number {
  return item.height / (textLines(item.text).length * LINE_HEIGHT)
}

/** Width of one line at font size 1, or null if the font can't write it */
export type MeasureLine = (line: string, font: TextFont, bold: boolean) => number | null

let measurer: Promise<MeasureLine> | null = null

/** Measure text with the fonts the PDF will use, so what's shown matches what's saved. */
export function loadTextMeasurer(): Promise<MeasureLine> {
  measurer ??= (async () => {
    const { PDFDocument, StandardFonts } = await import('pdf-lib')
    const doc = await PDFDocument.create()
    const fonts = new Map<string, PDFFont>()
    for (const name of Object.values(PDF_FONTS).flat())
      fonts.set(name, await doc.embedFont(StandardFonts[name]))
    return (line, font, bold) => {
      try {
        return fonts.get(PDF_FONTS[font][bold ? 1 : 0])!.widthOfTextAtSize(line, 1)
      }
      catch {
        return null
      }
    }
  })()
  return measurer
}

/** The box for text at a font size, from its top-left corner; null if the font can't write it. */
export function textBox(measure: MeasureLine, item: Pick<TextItem, 'text' | 'font' | 'bold'>, size: number): { width: number, height: number } | null {
  const lines = textLines(item.text)
  let widest = 0
  for (const line of lines) {
    const width = measure(line, item.font, item.bold)
    if (width === null)
      return null
    widest = Math.max(widest, width)
  }
  return { width: Math.max(widest, MIN_TEXT_WIDTH) * size, height: lines.length * size * LINE_HEIGHT }
}

// ---------- Pictures ----------

const MAX_PICTURE_SIDE = 2000

/** A picture to put on a page: scaled down if huge; PNG if it may be transparent, else JPG. */
export async function pictureFromFile(file: File): Promise<OverlayImage> {
  const bitmap = await decodeImage(file)
  const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const { canvas, context } = canvasOf(width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const photo = file.type === 'image/jpeg' || /\.(jpe?g|heic|heif)$/i.test(file.name)
  const blob = await encodeImage(canvas, photo ? 'image/jpeg' : 'image/png', 0.9)
  return { id: nextImageId(), url: URL.createObjectURL(blob), blob, width, height }
}

// ---------- Saving ----------

function hexToRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
}

/** Draw the items on the PDF's pages; `action` finishes "…, so <action>" for locked PDFs. */
export async function drawOverlay(file: File, items: OverlayItem[], images: OverlayImage[], action: string): Promise<Blob> {
  const { BlendMode, StandardFonts, degrees, rgb } = await import('pdf-lib')
  const pdf = await loadEditablePdf(file, action)

  // Each picture is stored once in the PDF, however many times it's placed
  const embedded = new Map<number, PDFImage>()
  for (const id of new Set(items.flatMap(item => item.kind === 'image' ? [item.imageId] : []))) {
    const image = images.find(i => i.id === id)
    if (!image)
      continue
    const bytes = await image.blob.arrayBuffer()
    embedded.set(id, image.blob.type === 'image/jpeg' ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes))
  }
  const fonts = new Map<string, PDFFont>()
  async function fontFor(item: TextItem): Promise<PDFFont> {
    const name = PDF_FONTS[item.font][item.bold ? 1 : 0]
    let font = fonts.get(name)
    if (!font) {
      font = await pdf.embedFont(StandardFonts[name])
      fonts.set(name, font)
    }
    return font
  }

  const pages = pdf.getPages()
  for (const item of byLayer(items)) {
    const page = pages[item.page - 1]
    if (!page)
      continue
    const view = pageView(page)
    const rotate = degrees(view.rotation)
    // A point given from the box's top-left corner (y down) → the page's own coordinates.
    // pdf-lib draws from a bottom-left corner, turned by the page's rotation.
    const at = (dx: number, dy: number) => view.toPdf(item.x + dx, view.height - item.y - dy)
    const { width, height } = item

    if (item.kind === 'image') {
      const image = embedded.get(item.imageId)
      if (image)
        page.drawImage(image, { ...at(0, height), width, height, rotate })
    }
    else if (item.kind === 'whiteout') {
      page.drawRectangle({ ...at(0, height), width, height, color: rgb(...hexToRgb(item.color)), rotate })
    }
    else if (item.kind === 'highlight') {
      page.drawRectangle({ ...at(0, height), width, height, color: rgb(...hexToRgb(item.color)), opacity: HIGHLIGHT_OPACITY, blendMode: BlendMode.Multiply, rotate })
    }
    else if (item.kind === 'rect') {
      // The outline is drawn centred on the path: inset it so it stays inside the box
      const w = Math.min(item.strokeWidth, width / 2, height / 2)
      page.drawRectangle({ ...at(w / 2, height - w / 2), width: width - w, height: height - w, borderColor: rgb(...hexToRgb(item.color)), borderWidth: w, rotate })
    }
    else if (item.kind === 'text') {
      const font = await fontFor(item)
      const size = fontSize(item)
      const color = rgb(...hexToRgb(item.color))
      for (const [i, line] of textLines(item.text).entries()) {
        if (!line.trim())
          continue
        try {
          page.drawText(line, { ...at(0, (i + BASELINE) * size * LINE_HEIGHT), size, font, color, rotate })
        }
        catch {
          throw new PdfEditError(t(TEXT_CHARSET_ERROR))
        }
      }
    }
  }
  return savePdf(pdf)
}
