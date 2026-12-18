// Add a text or image watermark to PDF pages, in the browser (pdf-lib). The
// watermark is drawn see-through on top of each page; everything else is left
// as it is, so the PDF's own text stays selectable.

import type { PDFFont } from 'pdf-lib'
import { t } from '@/lib/i18n'
import { loadEditablePdf, PdfEditError, pageView, savePdf } from '@/lib/pdfEdit'

export type WatermarkLayout = 'center' | 'tile'
export type WatermarkSize = 'small' | 'medium' | 'large'
export type Rgb = [number, number, number]

export interface WatermarkImage {
  bytes: ArrayBuffer
  type: 'image/png' | 'image/jpeg'
  width: number
  height: number
}

export interface WatermarkOptions {
  /** Text watermark, or the image when `image` is set */
  text: string
  image?: WatermarkImage | null
  color: Rgb
  /** 0–1 */
  opacity: number
  /** Degrees, counter-clockwise on the page as seen: 0 or 45 */
  angle: number
  size: WatermarkSize
  layout: WatermarkLayout
  /** 1-based pages to mark */
  pages: number[]
}

/** How wide the watermark is, as a share of the page (its diagonal when slanted, its width when level). */
const SHARE: Record<WatermarkLayout, Record<WatermarkSize, number>> = {
  center: { small: 0.35, medium: 0.55, large: 0.75 },
  tile: { small: 0.14, medium: 0.2, large: 0.28 },
}

export const TEXT_MAX_LENGTH = 60

// ---------- Measuring text (the same font in the preview and the PDF) ----------

let measuringFont: Promise<PDFFont> | null = null

async function boldFont(): Promise<PDFFont> {
  measuringFont ??= (async () => {
    const { PDFDocument, StandardFonts } = await import('pdf-lib')
    return (await PDFDocument.create()).embedFont(StandardFonts.HelveticaBold)
  })()
  return measuringFont
}

export interface TextMetrics {
  /** Width at size 1 */
  width: number
  /** Height of capital letters at size 1 */
  capHeight: number
}

/** Size of the text in Helvetica Bold, or an error message for characters it doesn't have. */
export async function measureText(text: string): Promise<TextMetrics | { error: string }> {
  const font = await boldFont()
  try {
    return { width: font.widthOfTextAtSize(text, 1), capHeight: 0.72 }
  }
  catch {
    return { error: t('Text watermarks can use English letters, numbers and common symbols. For other languages, use an image of your text instead.') }
  }
}

// ---------- Layout ----------

export interface Placement {
  /** The watermark's bottom-left corner (the text's baseline start), on the page as seen */
  x: number
  y: number
}

export interface WatermarkPlan {
  /** The watermark's width and height on this page, in points */
  width: number
  height: number
  /** Font size, for text */
  fontSize: number
  placements: Placement[]
}

/**
 * Where the watermark goes on a page of this size (as seen). `aspect` is the
 * watermark's width ÷ height; for text, `capHeight` is the height of its
 * capitals at size 1 and `textWidth` its width at size 1.
 */
export function planWatermark(
  pageWidth: number,
  pageHeight: number,
  item: { aspect: number, textWidth?: number },
  options: Pick<WatermarkOptions, 'angle' | 'size' | 'layout'>,
): WatermarkPlan {
  const radians = (options.angle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const span = options.angle ? Math.hypot(pageWidth, pageHeight) : pageWidth
  let width = SHARE[options.layout][options.size] * span
  let height = width / item.aspect
  // Short text or a tall image would get huge: keep it within the page
  const maxHeight = (options.layout === 'center' ? 0.3 : 0.12) * Math.min(pageWidth, pageHeight)
  if (height > maxHeight) {
    height = maxHeight
    width = height * item.aspect
  }
  const fontSize = item.textWidth ? width / item.textWidth : 0

  // The corner that puts the watermark's middle at (cx, cy), turned by the angle
  const corner = (cx: number, cy: number): Placement => ({
    x: cx - (width / 2) * cos + (height / 2) * sin,
    y: cy - (width / 2) * sin - (height / 2) * cos,
  })

  if (options.layout === 'center')
    return { width, height, fontSize, placements: [corner(pageWidth / 2, pageHeight / 2)] }

  // Tiled: rows of watermarks, every other row shifted by half a step, covering the page
  const boxWidth = Math.abs(width * cos) + Math.abs(height * sin)
  const boxHeight = Math.abs(width * sin) + Math.abs(height * cos)
  const gap = Math.max(height * 1.5, 0.04 * Math.min(pageWidth, pageHeight))
  const stepX = boxWidth + gap
  const stepY = options.angle ? boxHeight * 0.6 + gap : boxHeight + gap * 2
  const rows = Math.ceil(pageHeight / stepY) + 1
  const columns = Math.ceil(pageWidth / stepX) + 2
  const placements: Placement[] = []
  for (let row = 0; row < rows; row++) {
    const cy = pageHeight / 2 + (row - (rows - 1) / 2) * stepY
    const shift = row % 2 ? stepX / 2 : 0
    for (let column = 0; column < columns; column++) {
      const cx = pageWidth / 2 + (column - (columns - 1) / 2) * stepX + shift
      placements.push(corner(cx, cy))
    }
  }
  return { width, height, fontSize, placements }
}

// ---------- Drawing ----------

export async function addWatermark(file: File, options: WatermarkOptions): Promise<Blob> {
  if (!options.pages.length)
    throw new PdfEditError(t('Choose at least one page.'))
  const text = options.text.trim()
  if (!options.image && !text)
    throw new PdfEditError(t('Type the watermark text first.'))

  const { StandardFonts, degrees, rgb } = await import('pdf-lib')
  const pdf = await loadEditablePdf(file, t('a watermark can\'t be added'))

  let draw: (page: ReturnType<typeof pdf.getPages>[number], at: { x: number, y: number }, plan: WatermarkPlan, rotate: number) => void
  let item: { aspect: number, textWidth?: number }

  if (options.image) {
    const { image } = options
    let embedded
    try {
      embedded = image.type === 'image/png' ? await pdf.embedPng(image.bytes) : await pdf.embedJpg(image.bytes)
    }
    catch {
      throw new PdfEditError(t('Could not read the watermark image. Use a PNG or JPG file.'))
    }
    item = { aspect: image.width / image.height }
    draw = (page, at, plan, rotate) => page.drawImage(embedded, {
      ...at,
      width: plan.width,
      height: plan.height,
      opacity: options.opacity,
      rotate: degrees(rotate),
    })
  }
  else {
    const metrics = await measureText(text)
    if ('error' in metrics)
      throw new PdfEditError(metrics.error)
    const font = await pdf.embedFont(StandardFonts.HelveticaBold)
    item = { aspect: metrics.width / metrics.capHeight, textWidth: metrics.width }
    const color = rgb(...options.color)
    draw = (page, at, plan, rotate) => page.drawText(text, {
      ...at,
      size: plan.fontSize,
      font,
      color,
      opacity: options.opacity,
      rotate: degrees(rotate),
    })
  }

  const pages = pdf.getPages()
  for (const number of options.pages) {
    const page = pages[number - 1]
    if (!page)
      continue
    // Laid out on the page as it is seen, then turned with the page's own rotation
    const view = pageView(page)
    const plan = planWatermark(view.width, view.height, item, options)
    for (const spot of plan.placements)
      draw(page, view.toPdf(spot.x, spot.y), plan, options.angle + view.rotation)
  }
  return savePdf(pdf)
}
