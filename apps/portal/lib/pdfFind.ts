// Find text in a PDF and where it is on the pages, with pdf.js.

import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { Box } from '@/lib/pdfOverlay'

export interface FoundText {
  boxes: (Box & { page: number })[]
  /** How many times the text was found */
  matches: number
  /** Pages without any text, such as scans: they can't be searched */
  unsearchable: number
}

/** Width of text in a font family, in any unit: only proportions are used */
export type MeasureText = (text: string, fontFamily: string) => number

export function canvasMeasurer(): MeasureText {
  const context = document.createElement('canvas').getContext('2d')!
  return (text, fontFamily) => {
    context.font = `100px ${fontFamily}`
    return context.measureText(text).width
  }
}

/** Ignore capitals and accents: "jose" finds "José" */
function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

interface Letter {
  /** One folded character */
  char: string
  /** Where it came from; -1: a line break */
  item: number
  start: number
  end: number
}

export async function findText(pdf: PDFDocumentProxy, query: string, measure: MeasureText): Promise<FoundText> {
  const wanted = fold(query).replace(/\s+/g, ' ').trim()
  const found: FoundText = { boxes: [], matches: 0, unsearchable: 0 }
  if (!wanted)
    return found

  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number)
    const view = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    const items = content.items.filter(item => 'str' in item)
    if (!items.some(item => item.str.trim()))
      found.unsearchable++

    // The page as one line of letters, with single spaces
    const letters: Letter[] = []
    const add = (letter: Letter) => {
      if (/\s/.test(letter.char)) {
        if (letters.at(-1)?.char === ' ')
          return
        letter.char = ' '
      }
      letters.push(letter)
    }
    items.forEach((item, index) => {
      let at = 0
      for (const char of item.str) {
        for (const part of fold(char))
          add({ char: part, item: index, start: at, end: at + char.length })
        at += char.length
      }
      if (item.hasEOL)
        add({ char: ' ', item: -1, start: 0, end: 0 })
    })

    const line = letters.map(letter => letter.char)
    const target = [...wanted]
    for (let i = 0; i + target.length <= line.length; i++) {
      if (!target.every((char, offset) => line[i + offset] === char))
        continue
      found.matches++
      // One box for each piece of text the match runs through
      const pieces = new Map<number, { start: number, end: number }>()
      for (const { char, item, start, end } of letters.slice(i, i + target.length)) {
        if (item < 0 || char === ' ' && !pieces.has(item))
          continue
        const piece = pieces.get(item)
        pieces.set(item, piece ? { start: piece.start, end: Math.max(piece.end, end) } : { start, end })
      }
      for (const [index, { start, end }] of pieces) {
        const item = items[index]!
        const style = content.styles[item.fontName]
        const [a, b, c, d, e, f] = item.transform as [number, number, number, number, number, number]
        const size = Math.hypot(c, d) || Math.hypot(a, b)
        const along = Math.hypot(a, b) || size
        // Corners of the box in the text's own directions: along the line, and up
        let left = 0
        let right = item.width
        let bottom = Math.min(Math.max(style?.descent || -0.22, -0.3), -0.2) * size
        let top = Math.min(Math.max(style?.ascent || 0.9, 0.75), 1) * size
        if (style?.vertical) {
          [left, right, bottom, top] = [-size / 2, size / 2, -item.height, 0]
        }
        else if (item.dir !== 'rtl') { // right to left: all of it, as the letters run the other way
          const family = style?.fontFamily ?? 'sans-serif'
          const whole = measure(item.str, family) || 1
          left = item.width * measure(item.str.slice(0, start), family) / whole
          right = item.width * measure(item.str.slice(0, end), family) / whole
        }
        // The letter widths are an estimate: go a little past both ends
        const pad = 0.1 * size
        left -= pad
        right += pad
        const corners = [[left, bottom], [right, bottom], [left, top], [right, top]].map(([x, y]) =>
          view.convertToViewportPoint(e + (a / along) * x! + (c / size) * y!, f + (b / along) * x! + (d / size) * y!) as [number, number])
        const xs = corners.map(corner => corner[0])
        const ys = corners.map(corner => corner[1])
        const x = Math.max(0, Math.min(...xs))
        const y = Math.max(0, Math.min(...ys))
        const width = Math.min(view.width, Math.max(...xs)) - x
        const height = Math.min(view.height, Math.max(...ys)) - y
        if (width > 0 && height > 0)
          found.boxes.push({ page: number, x, y, width, height })
      }
      i += target.length - 1
    }
    page.cleanup()
  }
  return found
}

/** Pages with more text in `uncropped` (which has just these pages) than in the PDF as seen. */
export async function offPageText(pdf: PDFDocumentProxy, uncropped: PDFDocumentProxy, pages: number[]): Promise<Set<number>> {
  const length = async (source: PDFDocumentProxy, number: number) => {
    const page = await source.getPage(number)
    const { items } = await page.getTextContent()
    page.cleanup()
    return items.reduce((sum, item) => sum + ('str' in item ? item.str.replace(/\s/g, '').length : 0), 0)
  }
  const found = new Set<number>()
  for (const [index, number] of pages.entries()) {
    if (await length(uncropped, index + 1) > await length(pdf, number))
      found.add(number)
  }
  return found
}
