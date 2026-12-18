// Test PDFs, and where text ends up on their pages. Results are read back with
// pdf.js, so pdf-lib's output isn't checked by pdf-lib itself.

import { degrees, PDFDocument } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

export interface PageSpec {
  rotate?: number
  /** x, y, width, height */
  crop?: [number, number, number, number]
}

/** Upright, turned each way, and cropped (also while turned). */
export const PAGES: PageSpec[] = [
  {},
  { rotate: 90 },
  { rotate: 180 },
  { rotate: 270 },
  { crop: [50, 80, 400, 500] },
  { rotate: 90, crop: [50, 80, 400, 500] },
]

export async function makePdf(specs: PageSpec[] = PAGES): Promise<File> {
  const pdf = await PDFDocument.create()
  for (const spec of specs) {
    const page = pdf.addPage([600, 800])
    if (spec.rotate)
      page.setRotation(degrees(spec.rotate))
    if (spec.crop)
      page.setCropBox(...spec.crop)
  }
  return new File([await pdf.save() as BlobPart], 'test.pdf', { type: 'application/pdf' })
}

export interface SeenText {
  text: string
  /** Start of the baseline, from the top-left corner of the page as seen */
  x: number
  y: number
  width: number
  size: number
  /** Direction of the text on the page as seen: 0 is upright, counter-clockwise */
  angle: number
}

export interface SeenPage {
  width: number
  height: number
  texts: SeenText[]
}

export async function readPages(blob: Blob): Promise<SeenPage[]> {
  const task = getDocument({ data: new Uint8Array(await blob.arrayBuffer()), verbosity: 0 })
  const pdf = await task.promise
  const pages: SeenPage[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const view = page.getViewport({ scale: 1 })
    const { items } = await page.getTextContent()
    const texts = items.flatMap((item) => {
      if (!('str' in item) || !item.str.trim())
        return []
      const [a, b, , , e, f] = item.transform as number[]
      const [x, y] = view.convertToViewportPoint(e!, f!) as [number, number]
      const [x2, y2] = view.convertToViewportPoint(e! + a!, f! + b!) as [number, number]
      const angle = Math.round((Math.atan2(-(y2 - y), x2 - x) * 180) / Math.PI)
      return [{ text: item.str, x, y, width: item.width, size: Math.hypot(a!, b!), angle: angle === 0 ? 0 : angle }]
    })
    pages.push({ width: view.width, height: view.height, texts })
  }
  await task.destroy()
  return pages
}
