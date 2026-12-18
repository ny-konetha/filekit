// Making a signature image in the browser: drawn, typed in a handwriting font,
// or from a photo with the paper made transparent. Every signature ends up as a
// PNG with a transparent background, cropped tight to the ink.

import caveatUrl from '@fontsource/caveat/files/caveat-latin-400-normal.woff2?url'
import dancingScriptUrl from '@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff2?url'
import greatVibesUrl from '@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2?url'
import { msg, t } from '@/lib/i18n'
import { decodeImage, ImageProcessError } from '@/lib/imageProcess'
import { nextImageId, type OverlayImage } from '@/lib/pdfOverlay'

/** A transparent PNG, placed on pages like any picture */
export type Signature = OverlayImage

export const INK_COLORS = [
  { label: msg('Black'), css: '#111111' },
  { label: msg('Blue'), css: '#1d3f9a' },
]

/** Handwriting fonts for typed signatures (all SIL Open Font License) */
export const SIGNATURE_FONTS = [
  { family: 'Great Vibes', url: greatVibesUrl },
  { family: 'Dancing Script', url: dancingScriptUrl },
  { family: 'Caveat', url: caveatUrl },
]

const loaded = new Map<string, Promise<void>>()

/** Load a signature font once, so canvases can draw with it. */
export function loadSignatureFont(family: string): Promise<void> {
  const font = SIGNATURE_FONTS.find(f => f.family === family)
  if (!font)
    return Promise.resolve()
  let promise = loaded.get(family)
  if (!promise) {
    promise = new FontFace(family, `url(${font.url})`).load().then((face) => {
      document.fonts.add(face)
    })
    loaded.set(family, promise)
  }
  return promise
}

/** The bounding box of the visible pixels, or null for an empty canvas. */
function inkBounds(context: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = context.getImageData(0, 0, width, height)
  let top = height
  let left = width
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! > 8) {
        if (x < left)
          left = x
        if (x > right)
          right = x
        if (y < top)
          top = y
        bottom = y
      }
    }
  }
  return right < 0 ? null : { left, top, right, bottom }
}

/** Crop a canvas to its ink (plus a little room) and save it as a signature. */
export async function signatureFromCanvas(source: HTMLCanvasElement): Promise<Signature | null> {
  const context = source.getContext('2d', { willReadFrequently: true })!
  const bounds = inkBounds(context, source.width, source.height)
  if (!bounds)
    return null
  const pad = Math.round(Math.max(source.width, source.height) * 0.01) + 2
  const left = Math.max(0, bounds.left - pad)
  const top = Math.max(0, bounds.top - pad)
  const width = Math.min(source.width, bounds.right + pad + 1) - left
  const height = Math.min(source.height, bounds.bottom + pad + 1) - top
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(source, left, top, width, height, 0, 0, width, height)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new ImageProcessError(t('Could not create the signature.'))), 'image/png'))
  return { id: nextImageId(), url: URL.createObjectURL(blob), blob, width, height }
}

/** A typed name in a handwriting font. */
export async function typedSignature(name: string, family: string, color: string): Promise<Signature | null> {
  const text = name.trim()
  if (!text)
    return null
  await loadSignatureFont(family)
  const size = 120
  const font = `${size}px "${family}", cursive`
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = font
  const canvas = document.createElement('canvas')
  // Generous room: script fonts swash well past their measured width and height
  canvas.width = Math.ceil(measure.measureText(text).width + size * 1.5)
  canvas.height = Math.ceil(size * 2)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.font = font
  context.fillStyle = color
  context.textBaseline = 'middle'
  context.fillText(text, size * 0.75, canvas.height / 2)
  return signatureFromCanvas(canvas)
}

/**
 * A signature from a photo or scan. With `removeBackground`, light paper
 * becomes transparent and the ink is kept, with soft edges.
 */
export async function imageSignature(file: File, removeBackground: boolean): Promise<Signature | null> {
  const bitmap = await decodeImage(file)
  try {
    // Signatures don't need more than ~1600 px across
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    if (removeBackground) {
      const image = context.getImageData(0, 0, canvas.width, canvas.height)
      const { data } = image
      // The paper's brightness: the bright end of the image, so shadows on the paper go too
      const levels = new Uint32Array(256)
      for (let i = 0; i < data.length; i += 4)
        levels[Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!)]!++
      let count = 0
      let paper = 255
      for (let level = 255; level >= 0; level--) {
        count += levels[level]!
        if (count > (data.length / 4) * 0.5) {
          paper = level
          break
        }
      }
      const full = paper * 0.55 // this dark or darker: solid ink
      const none = paper * 0.85 // this light or lighter: paper
      for (let i = 0; i < data.length; i += 4) {
        const light = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!
        const alpha = light <= full ? 1 : light >= none ? 0 : (none - light) / (none - full)
        data[i + 3] = Math.round(data[i + 3]! * alpha)
      }
      context.putImageData(image, 0, 0)
    }
    return signatureFromCanvas(canvas)
  }
  finally {
    bitmap.close()
  }
}
