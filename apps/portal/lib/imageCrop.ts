// Crop, rotate and flip one image, in the browser with a canvas.

import { t } from '@/lib/i18n'
import { canvasOf, encodeImage, ImageProcessError, type OutputType } from '@/lib/imageProcess'

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface Orientation {
  /** Clockwise, in degrees */
  rotation: 0 | 90 | 180 | 270
  /** Mirrored left-right / top-bottom, after rotating */
  flipX: boolean
  flipY: boolean
}

/** Size of the image once rotated. */
export function orientedSize(width: number, height: number, rotation: number) {
  return rotation % 180 ? { width: height, height: width } : { width, height }
}

/** Draw the whole image, rotated and flipped, at `scale`, with its top-left corner at 0, 0. */
function drawOriented(context: CanvasRenderingContext2D, bitmap: ImageBitmap, orientation: Orientation, scale = 1) {
  const size = orientedSize(bitmap.width, bitmap.height, orientation.rotation)
  context.translate((size.width * scale) / 2, (size.height * scale) / 2)
  context.scale(orientation.flipX ? -1 : 1, orientation.flipY ? -1 : 1)
  context.rotate((orientation.rotation * Math.PI) / 180)
  const w = bitmap.width * scale
  const h = bitmap.height * scale
  context.drawImage(bitmap, -w / 2, -h / 2, w, h)
}

/** The rotated, flipped image for the screen, at most `maxSide` pixels across. */
export async function renderOriented(bitmap: ImageBitmap, orientation: Orientation, maxSide = 2000) {
  const full = orientedSize(bitmap.width, bitmap.height, orientation.rotation)
  const scale = Math.min(1, maxSide / Math.max(full.width, full.height))
  const { canvas, context } = canvasOf(Math.round(full.width * scale), Math.round(full.height * scale))
  drawOriented(context, bitmap, orientation, scale)
  const blob = await encodeImage(canvas, 'image/png', 1)
  return { url: URL.createObjectURL(blob), width: full.width, height: full.height }
}

/** The largest rectangle with this aspect ratio (width ÷ height) centred in the image; the whole image without one. */
export function fitRect(width: number, height: number, aspect: number | null): CropRect {
  if (!aspect)
    return { x: 0, y: 0, width, height }
  const w = Math.min(width, height * aspect)
  const h = w / aspect
  return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h }
}

/** Whole pixels, inside the image. */
export function roundRect(rect: CropRect, width: number, height: number): CropRect {
  const x = Math.min(Math.max(0, Math.round(rect.x)), width - 1)
  const y = Math.min(Math.max(0, Math.round(rect.y)), height - 1)
  return {
    x,
    y,
    width: Math.min(Math.max(1, Math.round(rect.width)), width - x),
    height: Math.min(Math.max(1, Math.round(rect.height)), height - y),
  }
}

export async function cropImage(bitmap: ImageBitmap, orientation: Orientation, rect: CropRect, type: OutputType): Promise<Blob> {
  const size = orientedSize(bitmap.width, bitmap.height, orientation.rotation)
  const crop = roundRect(rect, size.width, size.height)
  if (crop.width * crop.height > 100_000_000)
    throw new ImageProcessError(t('This area is too large for your browser. Choose a smaller one.'))
  const { canvas, context } = canvasOf(crop.width, crop.height)
  if (type === 'image/jpeg') {
    // JPG has no transparency: put transparent areas on white instead of black
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, crop.width, crop.height)
  }
  context.translate(-crop.x, -crop.y)
  drawOriented(context, bitmap, orientation)
  return encodeImage(canvas, type, 0.92)
}
