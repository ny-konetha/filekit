// Put signatures and text (a date, initials…) on PDF pages, in the browser
// (pdf-lib). Positions are on the page as it is seen, so rotated pages work.

import type { PDFFont } from 'pdf-lib'
import { loadEditablePdf, PdfEditError, pageView, savePdf } from '@/lib/pdfEdit'
import type { Signature } from '@/lib/signature'

interface PlacedBase {
  id: number
  /** 1-based page number */
  page: number
  /** Top-left corner and size, in points, on the page as seen (y runs down from the top) */
  x: number
  y: number
  width: number
  height: number
}

export type PlacedItem =
  | PlacedBase & { kind: 'signature', signatureId: number }
  | PlacedBase & { kind: 'text', text: string, color: string }

/** Text items: the font size is this share of the box height. */
export const TEXT_SIZE_RATIO = 0.8

let measuringFont: Promise<PDFFont> | null = null

/** Width of the text at size 1 in Helvetica, the font text items are saved in; null if it has characters Helvetica lacks. */
export async function textWidthAt1(text: string): Promise<number | null> {
  measuringFont ??= (async () => {
    const { PDFDocument, StandardFonts } = await import('pdf-lib')
    return (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)
  })()
  const font = await measuringFont
  try {
    return font.widthOfTextAtSize(text, 1)
  }
  catch {
    return null
  }
}

function hexToRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
}

export async function signPdf(file: File, items: PlacedItem[], signatures: Signature[]): Promise<Blob> {
  if (!items.length)
    throw new PdfEditError('Add your signature to a page first.')
  const { StandardFonts, degrees, rgb } = await import('pdf-lib')
  const pdf = await loadEditablePdf(file, 'it can\'t be signed')

  // Each signature is stored once in the PDF, however many times it's placed
  const images = new Map<number, Awaited<ReturnType<typeof pdf.embedPng>>>()
  for (const id of new Set(items.flatMap(item => item.kind === 'signature' ? [item.signatureId] : []))) {
    const signature = signatures.find(s => s.id === id)
    if (signature)
      images.set(id, await pdf.embedPng(await signature.png.arrayBuffer()))
  }
  const font = items.some(item => item.kind === 'text') ? await pdf.embedFont(StandardFonts.Helvetica) : null

  const pages = pdf.getPages()
  for (const item of items) {
    const page = pages[item.page - 1]
    if (!page)
      continue
    const view = pageView(page)
    // pdf-lib draws from the bottom-left corner, with y running up
    const corner = view.toPdf(item.x, view.height - item.y - item.height)
    const rotate = degrees(view.rotation)
    if (item.kind === 'signature') {
      const image = images.get(item.signatureId)
      if (image)
        page.drawImage(image, { ...corner, width: item.width, height: item.height, rotate })
    }
    else if (font && item.text.trim()) {
      const size = item.height * TEXT_SIZE_RATIO
      // Sit the text on a baseline a little above the box's bottom, as it's shown on screen
      const baseline = view.toPdf(item.x, view.height - item.y - item.height + item.height * 0.22)
      try {
        page.drawText(item.text, { ...baseline, size, font, color: rgb(...hexToRgb(item.color)), rotate })
      }
      catch {
        throw new PdfEditError('Text boxes can use English letters, numbers and common symbols. For other languages, type your text as a signature instead.')
      }
    }
  }
  return savePdf(pdf)
}
