// Render PDF pages to images in the browser with pdf.js: the PDF is never
// uploaded. pdf.js (~1 MB) is loaded the first time it's needed.

import type { PDFDocumentProxy } from 'pdfjs-dist'
import { t } from '@/lib/i18n'

export type PageImageType = 'image/jpeg' | 'image/png'

/** Pages larger than this (pixels) are rendered at a lower resolution, so the browser doesn't run out of memory */
const MAX_PIXELS = 50_000_000

export class PdfRenderError extends Error {}

async function pdfjs() {
  const [lib, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  lib.GlobalWorkerOptions.workerSrc = worker.default
  return lib
}

/** `assets`: where the pdf.js data files are served, e.g. "/pdfjs/5.4.0" (see nuxt.config.ts) */
export async function openPdf(file: File, assets: string): Promise<PDFDocumentProxy> {
  const lib = await pdfjs()
  const base = assets.replace(/\/$/, '')
  try {
    return await lib.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: `${base}/cmaps/`,
      standardFontDataUrl: `${base}/standard_fonts/`,
      wasmUrl: `${base}/wasm/`,
      iccUrl: `${base}/iccs/`,
    }).promise
  }
  catch (err: any) {
    if (err?.name === 'PasswordException')
      throw new PdfRenderError(t('This PDF is password-protected. Remove the password and try again.'))
    throw new PdfRenderError(t('Could not read this PDF. Is it a valid PDF?'))
  }
}

export interface PageImage {
  page: number
  blob: Blob
  width: number
  height: number
  /** Lowered from the chosen DPI because the page is very large */
  reduced: boolean
}

/** `paint` draws on top of the page; `scale` is pixels per point. */
export async function renderPage(pdf: PDFDocumentProxy, number: number, dpi: number, type: PageImageType, quality = 0.9, paint?: (context: CanvasRenderingContext2D, scale: number) => void): Promise<PageImage> {
  const page = await pdf.getPage(number)
  try {
    let scale = dpi / 72
    const natural = page.getViewport({ scale })
    const reduced = natural.width * natural.height > MAX_PIXELS
    if (reduced)
      scale *= Math.sqrt(MAX_PIXELS / (natural.width * natural.height))
    const viewport = page.getViewport({ scale })

    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    // White background (the default), so JPG and PNG look like the PDF
    await page.render({ canvas, viewport }).promise
    if (paint) {
      const context = canvas.getContext('2d')!
      // Plain painting in pixels (not reset(), which also wipes the page)
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalAlpha = 1
      context.globalCompositeOperation = 'source-over'
      paint(context, scale)
    }

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))
    canvas.width = canvas.height = 0 // free the memory now, not at the next GC
    if (!blob)
      throw new PdfRenderError(t('Page {number} is too large for your browser. Choose a lower resolution.', { number }))
    return { page: number, blob, width: Math.floor(viewport.width), height: Math.floor(viewport.height), reduced }
  }
  finally {
    page.cleanup()
  }
}

/** A small preview of a page, at most `maxSide` pixels on its longer side (page rotation included). */
export async function renderThumbnail(pdf: PDFDocumentProxy, number: number, maxSide = 240): Promise<PageImage> {
  const page = await pdf.getPage(number)
  const { width, height } = page.getViewport({ scale: 1 })
  page.cleanup()
  return renderPage(pdf, number, (72 * maxSide) / Math.max(width, height), 'image/jpeg', 0.75)
}
