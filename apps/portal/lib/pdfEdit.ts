// Shared by the browser tools that draw on PDF pages (page numbers, watermarks):
// opening a PDF for editing, and placing things on a page as it is seen.

import type { PDFDocument, PDFPage } from 'pdf-lib'
import { t } from '@/lib/i18n'

export class PdfEditError extends Error {}

/** Open a PDF with pdf-lib; `action` finishes "…, so <action>", e.g. "page numbers can't be added". */
export async function loadEditablePdf(file: File, action: string): Promise<PDFDocument> {
  const { PDFDocument } = await import('pdf-lib')
  try {
    return await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
  }
  catch (err: any) {
    if (err?.name === 'EncryptedPDFError' || /encrypt/i.test(err?.message ?? ''))
      throw new PdfEditError(t('This PDF has editing restrictions (a password), so {action}. Remove it with the Unlock PDF tool first, then try again.', { action }))
    throw new PdfEditError(t('Could not read this PDF. Is it a valid PDF?'))
  }
}

export async function savePdf(pdf: PDFDocument): Promise<Blob> {
  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

export interface PageView {
  /** Size of the page as it is seen: the visible area (crop box), rotation applied */
  width: number
  height: number
  /** The page's own rotation: add it to an angle on the page as seen */
  rotation: number
  /** A point on the page as seen (points from its bottom-left corner) → the page's own coordinates */
  toPdf: (x: number, y: number) => { x: number, y: number }
}

export function pageView(page: PDFPage): PageView {
  // The visible area, which can be smaller than the page and not start at 0, 0
  const box = page.getCropBox()
  const rotation = ((page.getRotation().angle % 360) + 360) % 360
  const sideways = rotation === 90 || rotation === 270
  return {
    width: sideways ? box.height : box.width,
    height: sideways ? box.width : box.height,
    rotation,
    toPdf(x, y) {
      const [ux, uy] = rotation === 90
        ? [box.width - y, x]
        : rotation === 180
          ? [box.width - x, box.height - y]
          : rotation === 270
            ? [y, box.height - x]
            : [x, y]
      return { x: box.x + ux, y: box.y + uy }
    },
  }
}
