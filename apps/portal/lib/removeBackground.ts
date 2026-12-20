// Remove an image's background. The server finds the subject in a reduced copy and
// answers with a mask (a PNG whose transparency is the cut-out); the original is cut
// out here, at full size, so that changing the background needs no new request.

import { postFiles } from '@/lib/api'
import { canvasOf, drawScaled, encodeImage, type OutputType } from '@/lib/imageProcess'

// Twice what the model looks at: enough for sharp edges, quick to send
const UPLOAD_SIDE = 2048
// iPhones can't make larger canvases
const MAX_PIXELS = 16_000_000

/** Reduce a size to fit a longest side or a number of pixels; never enlarges. */
export function fitSize(width: number, height: number, limit: { side?: number, pixels?: number }) {
  const scale = Math.min(
    1,
    limit.side ? limit.side / Math.max(width, height) : 1,
    limit.pixels ? Math.sqrt(limit.pixels / (width * height)) : 1,
  )
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) }
}

/** The image with a transparent background. */
export async function cutOut(bitmap: ImageBitmap, baseUrl: string, signal?: AbortSignal): Promise<HTMLCanvasElement> {
  const small = fitSize(bitmap.width, bitmap.height, { side: UPLOAD_SIDE })
  const copy = await encodeImage(drawScaled(bitmap, small.width, small.height, true), 'image/jpeg', 0.92)
  const reply = await postFiles({
    baseUrl,
    endpoint: '/image/background-mask',
    files: [['file', new File([copy], 'image.jpg', { type: 'image/jpeg' })]],
    signal,
  })
  const mask = await createImageBitmap(reply)
  const { width, height } = fitSize(bitmap.width, bitmap.height, { pixels: MAX_PIXELS })
  const { canvas, context } = canvasOf(width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  context.globalCompositeOperation = 'destination-in' // keep only what the mask covers
  context.drawImage(mask, 0, 0, width, height)
  mask.close()
  return canvas
}

/** Save the cut-out: PNG when transparent, JPG on a colour (no transparency to keep, much smaller). */
export async function saveCutOut(cutout: HTMLCanvasElement, color: string | null): Promise<{ blob: Blob, type: OutputType }> {
  if (!color)
    return { blob: await encodeImage(cutout, 'image/png', 1), type: 'image/png' }
  const { canvas, context } = canvasOf(cutout.width, cutout.height)
  context.fillStyle = color
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(cutout, 0, 0)
  return { blob: await encodeImage(canvas, 'image/jpeg', 0.92), type: 'image/jpeg' }
}
