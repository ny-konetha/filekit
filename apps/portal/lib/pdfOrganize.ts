// Build a new PDF from the pages of an existing one: in a new order, rotated,
// some left out. Pages are copied as they are (pdf-lib), so text stays
// selectable and quality is unchanged. Runs in the browser.

import { t } from '@/lib/i18n'

export interface PagePlan {
  /** 1-based page number in the original PDF */
  source: number
  /** Degrees to add to the page's own rotation: 0, 90, 180 or 270 */
  rotation: number
}

export class PdfOrganizeError extends Error {}

export async function organizePdf(file: File, plan: PagePlan[]): Promise<Blob> {
  if (!plan.length)
    throw new PdfOrganizeError(t('Keep at least one page.'))
  const { PDFDocument, degrees } = await import('pdf-lib')

  let source
  try {
    source = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
  }
  catch (err: any) {
    if (err?.name === 'EncryptedPDFError' || /encrypt/i.test(err?.message ?? ''))
      throw new PdfOrganizeError(t('This PDF has editing restrictions (a password), so its pages can\'t be changed. Remove it with the Unlock PDF tool first, then try again.'))
    throw new PdfOrganizeError(t('Could not read this PDF. Is it a valid PDF?'))
  }

  const output = await PDFDocument.create()
  const pages = await output.copyPages(source, plan.map(page => page.source - 1))
  pages.forEach((page, i) => {
    const angle = (page.getRotation().angle + plan[i]!.rotation) % 360
    page.setRotation(degrees((angle + 360) % 360))
    output.addPage(page)
  })
  const title = source.getTitle()
  if (title)
    output.setTitle(title)
  const bytes = await output.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}
