// Add page numbers to a PDF, in the browser (pdf-lib). The numbers are real text
// drawn on top of each page; everything else is left as it is.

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

export class PdfPageNumberError extends Error {}

const COLOR = 0.15 // dark grey: reads as black, but softer next to the page's own text

export function numberLabel(format: NumberFormat, n: number, total: number): string {
  switch (format) {
    case 'page-n': return `Page ${n}`
    case 'n-of-total': return `${n} / ${total}`
    case 'page-n-of-total': return `Page ${n} of ${total}`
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
    throw new PdfPageNumberError('Choose at least one page to number.')
  const { PDFDocument, StandardFonts, degrees, rgb } = await import('pdf-lib')

  let pdf
  try {
    pdf = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
  }
  catch (err: any) {
    if (err?.name === 'EncryptedPDFError' || /encrypt/i.test(err?.message ?? ''))
      throw new PdfPageNumberError('This PDF has editing restrictions (a password), so page numbers can\'t be added. Remove it with the Unlock PDF tool first, then try again.')
    throw new PdfPageNumberError('Could not read this PDF. Is it a valid PDF?')
  }

  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const labels = pageLabels(options)
  const pages = pdf.getPages()
  for (const [number, label] of labels) {
    const page = pages[number - 1]
    if (!page)
      continue
    // The visible area, which can be smaller than the page and not start at 0, 0
    const box = page.getCropBox()
    const rotation = ((page.getRotation().angle % 360) + 360) % 360
    const sideways = rotation === 90 || rotation === 270
    const width = sideways ? box.height : box.width
    const height = sideways ? box.width : box.height
    const textWidth = font.widthOfTextAtSize(label, options.size)
    const { x: vx, y: vy } = labelPosition(options.position, width, height, textWidth, options.size)

    // From the page as seen back to the page's own coordinates, so the number
    // is upright however the page is rotated
    const [ux, uy] = rotation === 90
      ? [box.width - vy, vx]
      : rotation === 180
        ? [box.width - vx, box.height - vy]
        : rotation === 270
          ? [vy, box.height - vx]
          : [vx, vy]
    page.drawText(label, {
      x: box.x + ux,
      y: box.y + uy,
      size: options.size,
      font,
      color: rgb(COLOR, COLOR, COLOR),
      rotate: degrees(rotation),
    })
  }

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}
