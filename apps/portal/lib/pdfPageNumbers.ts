// Add page numbers to a PDF, in the browser (pdf-lib). The numbers are real text
// drawn on top of each page; everything else is left as it is.

import { t } from '@/lib/i18n'
import { loadEditablePdf, PdfEditError, pageView, savePdf } from '@/lib/pdfEdit'

export type NumberPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
export type NumberFormat = 'n' | 'page-n' | 'n-of-total' | 'page-n-of-total'

export interface PageNumberOptions {
  position: NumberPosition
  format: NumberFormat
  /** Font size in points */
  size: number
  /** 1-based pages to number, in order */
  pages: number[]
  /** The number shown on the first numbered page */
  start: number
}

const COLOR = 0.15 // dark grey: reads as black, but softer next to the page's own text

export function numberLabel(format: NumberFormat, n: number, total: number): string {
  switch (format) {
    case 'page-n': return t('Page {n}', { n })
    case 'n-of-total': return `${n} / ${total}`
    case 'page-n-of-total': return t('Page {n} of {total}', { n, total })
    default: return String(n)
  }
}

/** The label for each numbered page: page number (1-based) → text. */
export function pageLabels(options: Pick<PageNumberOptions, 'format' | 'pages' | 'start'>): Map<number, string> {
  const total = options.start + options.pages.length - 1
  return new Map(options.pages.map((page, i) => [page, numberLabel(options.format, options.start + i, total)]))
}

/** Distance from the page edges, in points: about 5% of the page, within sensible bounds. */
export function pageMargin(width: number, height: number): number {
  return Math.min(40, Math.max(14, Math.min(width, height) * 0.05))
}

/**
 * Where the label goes on the page as it is seen (rotation applied), in points
 * from the bottom-left corner: x of the text's start, y of its baseline.
 */
export function labelPosition(position: NumberPosition, width: number, height: number, textWidth: number, size: number) {
  const margin = pageMargin(width, height)
  const [vertical, horizontal] = position.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right']
  const x = horizontal === 'left' ? margin : horizontal === 'right' ? width - margin - textWidth : (width - textWidth) / 2
  const y = vertical === 'bottom' ? margin : height - margin - size * 0.75 // cap height ≈ 0.72 × size in Helvetica
  return { x, y }
}

export async function addPageNumbers(file: File, options: PageNumberOptions): Promise<Blob> {
  if (!options.pages.length)
    throw new PdfEditError(t('Choose at least one page to number.'))
  const { StandardFonts, degrees, rgb } = await import('pdf-lib')
  const pdf = await loadEditablePdf(file, t('page numbers can\'t be added'))

  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const pages = pdf.getPages()
  for (const [number, label] of pageLabels(options)) {
    const page = pages[number - 1]
    if (!page)
      continue
    // Placed on the page as it is seen, so the number is upright however it's rotated
    const view = pageView(page)
    const textWidth = font.widthOfTextAtSize(label, options.size)
    const spot = labelPosition(options.position, view.width, view.height, textWidth, options.size)
    page.drawText(label, {
      ...view.toPdf(spot.x, spot.y),
      size: options.size,
      font,
      color: rgb(COLOR, COLOR, COLOR),
      rotate: degrees(view.rotation),
    })
  }
  return savePdf(pdf)
}
