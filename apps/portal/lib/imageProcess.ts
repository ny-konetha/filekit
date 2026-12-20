// Image compress / resize / convert, done entirely in the browser with a
// canvas: files never leave the user's device. HEIC (iPhone photos) is decoded
// with heic-to, loaded only when a HEIC file is processed (it's ~3 MB).
// Re-encoding drops metadata (EXIF, GPS), after applying the EXIF rotation.

import { msg, t } from '@/lib/i18n'

export type OutputType = 'image/jpeg' | 'image/png' | 'image/webp'

export const FORMAT_NAMES: Record<OutputType, string> = {
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
}

const EXTENSIONS: Record<OutputType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

/** What the file picker accepts. HEIC often arrives without a MIME type, hence the extensions. */
export const IMAGE_ACCEPT = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
  'image/heic',
  'image/heif',
  '.heic',
  '.heif',
]

export const IMAGE_FORMATS_HINT = msg('JPG, PNG, WebP, HEIC, GIF, BMP or AVIF')

export interface ProcessOptions {
  /** 'original' keeps JPG, PNG and WebP as they are; HEIC becomes JPG, the rest PNG */
  type: OutputType | 'original'
  /** 0–1, for JPG and WebP */
  quality: number
  /** New size from the original size; omit to keep it */
  size?: (width: number, height: number) => { width: number, height: number }
  /** Compressing: if the result isn't smaller, keep the original file */
  keepSmaller?: boolean
  /** Added to the file name, e.g. "-compressed" */
  suffix?: string
}

export interface ProcessedImage {
  blob: Blob
  name: string
  width: number
  height: number
  originalWidth: number
  originalHeight: number
  /** The original was already smaller than anything we could make */
  unchanged: boolean
}

export class ImageProcessError extends Error {}

export function isHeic(file: File): boolean {
  return /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

export function outputType(file: File, type: ProcessOptions['type']): OutputType {
  if (type !== 'original')
    return type
  if (file.type in EXTENSIONS)
    return file.type as OutputType
  return isHeic(file) ? 'image/jpeg' : 'image/png'
}

/** Decode any supported image, with its EXIF rotation applied. */
export async function decodeImage(file: File): Promise<ImageBitmap> {
  try {
    if (isHeic(file)) {
      const { heicTo } = await import('heic-to')
      return await heicTo({ blob: file, type: 'bitmap' })
    }
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  }
  catch {
    throw new ImageProcessError(t('This image can\'t be read. It may be damaged, or your browser doesn\'t support its format.'))
  }
}

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context)
    throw new ImageProcessError(t('Your browser couldn\'t create the image. Try a smaller one.'))
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

/**
 * Draw at the new size. Large reductions are done in halving steps: one big
 * jump in a single draw skips pixels and looks jagged.
 */
export function drawScaled(source: ImageBitmap, width: number, height: number, opaque: boolean): HTMLCanvasElement {
  let current: CanvasImageSource = source
  let w = source.width
  let h = source.height
  while (w / 2 >= width && h / 2 >= height) {
    w = Math.round(w / 2)
    h = Math.round(h / 2)
    const step = canvasOf(w, h)
    step.context.drawImage(current, 0, 0, w, h)
    current = step.canvas
  }
  const { canvas, context } = canvasOf(width, height)
  if (opaque) {
    // JPG has no transparency: put transparent areas on white instead of black
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
  }
  context.drawImage(current, 0, 0, width, height)
  return canvas
}

export function encodeImage(canvas: HTMLCanvasElement, type: OutputType, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob)
        reject(new ImageProcessError(t('The image is too large for your browser. Try resizing it smaller.')))
      else if (blob.type !== type) // browsers fall back to PNG for formats they can't write
        reject(new ImageProcessError(t('Your browser can\'t save {type} images. Choose another format.', { type: FORMAT_NAMES[type] })))
      else
        resolve(blob)
    }, type, quality)
  })
}

export function outputName(file: File, type: OutputType, suffix = ''): string {
  const stem = file.name.replace(/\.[^.]+$/, '') || 'image'
  return `${stem}${suffix}.${EXTENSIONS[type]}`
}

export async function processImage(file: File, options: ProcessOptions): Promise<ProcessedImage> {
  const type = outputType(file, options.type)
  const bitmap = await decodeImage(file)
  try {
    const original = { width: bitmap.width, height: bitmap.height }
    const target = options.size ? options.size(original.width, original.height) : original
    const width = Math.max(1, Math.round(target.width))
    const height = Math.max(1, Math.round(target.height))
    if (width * height > 100_000_000)
      throw new ImageProcessError(t('{width} × {height} pixels is too large. Choose a smaller size.', { width, height }))

    const blob = await encodeImage(drawScaled(bitmap, width, height, type === 'image/jpeg'), type, options.quality)
    const name = outputName(file, type, options.suffix)
    const sameFile = type === file.type && width === original.width && height === original.height
    if (options.keepSmaller && sameFile && blob.size >= file.size)
      return { blob: file, name, width, height, originalWidth: original.width, originalHeight: original.height, unchanged: true }
    return { blob, name, width, height, originalWidth: original.width, originalHeight: original.height, unchanged: false }
  }
  finally {
    bitmap.close()
  }
}

export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024)
    return `${Number((bytes / 1024 / 1024).toFixed(1))} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
