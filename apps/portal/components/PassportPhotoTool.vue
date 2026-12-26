<script setup lang="ts">
import { CircleAlert, CircleCheck, Download, LoaderCircle, Printer, RotateCcw, ShieldCheck, UserRound } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { blobApiErrorMessage, isAbortError, postFiles, postFilesForJson } from '@/lib/api'
import { t } from '@/lib/i18n'
import { canvasOf, decodeImage, drawScaled, encodeImage, formatSize, IMAGE_ACCEPT, IMAGE_FORMATS_HINT, ImageProcessError } from '@/lib/imageProcess'
import {
  type Adjustment,
  fillsPhoto,
  findCrown,
  findSpec,
  guessCrown,
  type HeadPosition,
  headSize,
  MAX_ENLARGEMENT,
  NO_ADJUSTMENT,
  PHOTO_SPECS,
  type PhotoSpecId,
  photoPixels,
  placePhoto,
  SHEET_DPI,
  sheetLayout,
} from '@/lib/passportPhoto'
import { fitSize } from '@/lib/removeBackground'

// Passport photos: the face is found, and the photo scaled and cropped so that the head
// is the size each country asks for. People can then adjust it by hand. Nothing else
// in the photo changes: edited photos (a replaced background, too) are rejected. The
// server only measures, from a reduced copy: where the face is, and where the person
// stands out from the background (the top of the head). The photo is drawn here.

// only: a country's own page, with no choice of size
const props = withDefaults(defineProps<{ spec?: PhotoSpecId, only?: boolean }>(), { spec: 'us', only: false })

const config = useRuntimeConfig()
const MAX_FILE_SIZE = 50 * 1024 * 1024
const FACE_SIDE = 2048 // the reduced copy sent to be measured
const MAX_PIXELS = 16_000_000 // iPhones can't make larger canvases
const GAP_COLOR = '#ffffff' // where the photo doesn't reach; the page warns about it
const PREVIEW_WIDTH = 480

interface FaceReply {
  width: number
  height: number
  faces: number
  face: { x: number, y: number, width: number, right_eye: { x: number, y: number }, left_eye: { x: number, y: number }, chin: number }
}

const specId = ref<PhotoSpecId>(props.spec)
const spec = computed(() => findSpec(specId.value))
const SPECS: OptionGroup = {
  name: 'spec',
  label: t('Photo for'),
  options: PHOTO_SPECS.map(item => ({
    value: item.id,
    label: t(item.name),
    hint: item.id === 'us' ? t('2 × 2 in') : t('{width} × {height} mm', { width: item.widthMm, height: item.heightMm }),
  })),
}

const file = ref<File | null>(null)
const working = ref(false)
const error = ref<string | null>(null)
const photo = shallowRef<HTMLCanvasElement | null>(null)
const head = ref<HeadPosition | null>(null)
const faceCount = ref(0)
const crownGuessed = ref(false)
const adjust = reactive<Adjustment>({ ...NO_ADJUSTMENT })
const showGuides = ref(true)
const preview = ref<HTMLCanvasElement | null>(null)
interface Saved { url: string, name: string, size: number }
const result = ref<{ photo: Saved, sheet: Saved } | null>(null)
const layout = computed(() => sheetLayout(spec.value))
let request: AbortController | null = null

const size = computed(() => head.value && headSize(spec.value, head.value, adjust))
const blurry = computed(() => head.value && placePhoto(spec.value, head.value, adjust).scale > MAX_ENLARGEMENT)
const fills = computed(() => !head.value || !photo.value || fillsPhoto(spec.value, head.value, adjust, photo.value))

// Guide lines, in % of the photo's height: where the top of the head goes, and the
// band the chin must be in for the head to be an allowed size
const guides = computed(() => {
  const { heightMm, topMm, headMm } = spec.value
  return {
    top: (topMm / heightMm) * 100,
    chinFrom: ((topMm + headMm[0]) / heightMm) * 100,
    chinTo: ((topMm + headMm[1]) / heightMm) * 100,
  }
})

function draw(canvas: HTMLCanvasElement, factor: number) {
  if (!photo.value || !head.value)
    return
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.fillStyle = GAP_COLOR
  context.fillRect(0, 0, canvas.width, canvas.height)
  const place = placePhoto(spec.value, head.value, adjust)
  context.save()
  context.scale(factor, factor)
  context.translate(place.x, place.y)
  context.rotate(place.rotate)
  context.scale(place.scale, place.scale)
  context.drawImage(photo.value, -place.sourceX, -place.sourceY)
  context.restore()
}

let frame = 0
function redraw() {
  clearResult()
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const canvas = preview.value
    if (!canvas)
      return
    const full = photoPixels(spec.value)
    canvas.width = PREVIEW_WIDTH
    canvas.height = Math.round(PREVIEW_WIDTH * full.height / full.width)
    draw(canvas, PREVIEW_WIDTH / full.width)
  })
}
watch([specId, () => ({ ...adjust }), photo, preview], redraw)

/**
 * The top of the head, hair included: where the person starts above the face, in a band
 * as wide as the face. The mask is the reduced copy's size, like the face positions.
 */
async function crownFromMask(maskBlob: Blob, face: FaceReply['face'], eyesY: number): Promise<number | null> {
  const mask = await createImageBitmap(maskBlob)
  const { canvas, context } = canvasOf(mask.width, mask.height)
  context.drawImage(mask, 0, 0)
  mask.close()
  const left = Math.max(0, Math.floor(face.x))
  const width = Math.max(1, Math.min(canvas.width - left, Math.round(face.width)))
  const bandHeight = Math.max(1, Math.floor(eyesY))
  return findCrown(context.getImageData(left, 0, width, bandHeight).data, width, bandHeight)
}

/** Where the head is, in the photo's pixels: measured on a reduced copy. */
async function findHead(bitmap: ImageBitmap, full: HTMLCanvasElement, signal: AbortSignal): Promise<HeadPosition> {
  const small = fitSize(bitmap.width, bitmap.height, { side: FACE_SIDE })
  const copy = await encodeImage(drawScaled(bitmap, small.width, small.height, true), 'image/jpeg', 0.92)
  const upload = (): [string, File][] => [['file', new File([copy], 'photo.jpg', { type: 'image/jpeg' })]]
  const baseUrl = config.public.apiOcrUrl
  const [reply, maskBlob] = await Promise.all([
    postFilesForJson<FaceReply>({ baseUrl, endpoint: '/image/face', files: upload(), signal }),
    // Without a mask (no clear subject) the top of the head is estimated from the face
    postFiles({ baseUrl, endpoint: '/image/background-mask', files: upload(), signal }).catch((err) => {
      if (signal.aborted || isAbortError(err))
        throw err
      return null
    }),
  ])
  faceCount.value = reply.faces
  const { face } = reply
  const eyesY = (face.right_eye.y + face.left_eye.y) / 2
  const crown = maskBlob && await crownFromMask(maskBlob, face, eyesY)
  crownGuessed.value = crown === null

  const k = full.width / reply.width
  return {
    crown: (crown ?? guessCrown(eyesY, face.chin)) * k,
    chin: face.chin * k,
    centerX: ((face.right_eye.x + face.left_eye.x) / 2) * k,
  }
}

async function onSelect(selected: File) {
  reset()
  file.value = selected
  working.value = true
  const controller = request = new AbortController()
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await decodeImage(selected)
    const size = fitSize(bitmap.width, bitmap.height, { pixels: MAX_PIXELS })
    const { canvas } = canvasOf(size.width, size.height)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, size.width, size.height)
    const found = await findHead(bitmap, canvas, controller.signal)
    if (controller.signal.aborted)
      return
    head.value = found
    photo.value = canvas
  }
  catch (err: any) {
    if (controller.signal.aborted || isAbortError(err))
      return
    const message = err instanceof ImageProcessError ? err.message : await blobApiErrorMessage(err)
    reset()
    error.value = message
  }
  finally {
    bitmap?.close()
    if (request === controller)
      working.value = false
  }
}

// Dragging the photo moves it
let drag: { x: number, y: number, moveX: number, moveY: number } | null = null
function onPointerDown(event: PointerEvent) {
  drag = { x: event.clientX, y: event.clientY, moveX: adjust.moveXMm, moveY: adjust.moveYMm }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function onPointerMove(event: PointerEvent) {
  if (!drag || !preview.value)
    return
  const mmPerPixel = spec.value.widthMm / preview.value.clientWidth
  adjust.moveXMm = Math.round((drag.moveX + (event.clientX - drag.x) * mmPerPixel) * 10) / 10
  adjust.moveYMm = Math.round((drag.moveY + (event.clientY - drag.y) * mmPerPixel) * 10) / 10
}
function onPointerUp() {
  drag = null
}

function resetAdjustment() {
  Object.assign(adjust, NO_ADJUSTMENT)
}

/** Copies of the photo on a print sheet, with grey lines to cut along. */
function drawSheet(photoCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const { widthMm, heightMm, copies } = layout.value
  const px = (valueMm: number) => valueMm * SHEET_DPI / 25.4
  const { canvas, context } = canvasOf(Math.round(px(widthMm)), Math.round(px(heightMm)))
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.strokeStyle = '#b0b0b0'
  context.lineWidth = 1
  const width = Math.round(px(spec.value.widthMm))
  const height = Math.round(px(spec.value.heightMm))
  for (const copy of copies) {
    const x = Math.round(px(copy.x))
    const y = Math.round(px(copy.y))
    context.drawImage(photoCanvas, x, y, width, height)
    context.strokeRect(x - 0.5, y - 0.5, width + 1, height + 1) // just outside the photo
  }
  return canvas
}

async function save() {
  const full = photoPixels(spec.value)
  const { canvas } = canvasOf(full.width, full.height)
  draw(canvas, 1)
  const [photoBlob, sheetBlob] = await Promise.all([
    encodeImage(canvas, 'image/jpeg', 0.95),
    encodeImage(drawSheet(canvas), 'image/jpeg', 0.95),
  ])
  clearResult()
  const id = spec.value.id
  result.value = {
    photo: { url: URL.createObjectURL(photoBlob), name: `passport-photo-${id}.jpg`, size: photoBlob.size },
    sheet: { url: URL.createObjectURL(sheetBlob), name: `passport-photo-${id}-print.jpg`, size: sheetBlob.size },
  }
}

function clearResult() {
  if (result.value) {
    URL.revokeObjectURL(result.value.photo.url)
    URL.revokeObjectURL(result.value.sheet.url)
  }
  result.value = null
}

function reset() {
  request?.abort()
  request = null
  clearResult()
  photo.value = null
  head.value = null
  file.value = null
  error.value = null
  faceCount.value = 0
  crownGuessed.value = false
  working.value = false
  resetAdjustment()
}

onBeforeUnmount(reset)

const mm = (value: number) => (Math.round(value * 10) / 10).toLocaleString()
</script>

<template>
  <div class="space-y-6">
    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!photo">
      <div v-if="!only" class="mx-auto max-w-xl">
        <OptionPicker v-model="specId" :group="SPECS" :disabled="working" />
      </div>
      <div v-if="working" class="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-sm" role="status">
        <p class="text-muted-foreground flex items-center gap-2">
          <LoaderCircle class="size-4 animate-spin" />
          {{ t('Finding your face…') }}
        </p>
        <Button variant="outline" size="sm" @click="reset">{{ t('Cancel') }}</Button>
      </div>
      <FileDropzone
        v-else
        :accept="IMAGE_ACCEPT"
        :max-size="MAX_FILE_SIZE"
        :hint="t('{formats} · up to {size}', { formats: t(IMAGE_FORMATS_HINT), size: formatSize(MAX_FILE_SIZE) })"
        @select="onSelect"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-center text-sm">
        <ShieldCheck class="size-4 shrink-0" />
        {{ t('A reduced copy of your photo is sent to our server to find your face, and deleted straight away.') }}
      </p>
      <p class="text-muted-foreground mx-auto max-w-xl text-center text-sm">
        {{ t('Take the photo in front of a plain white or off-white wall, in even light. The background is kept as it is: passport offices reject photos with an edited background.') }}
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <Card class="min-w-0">
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <UserRound class="size-4 shrink-0" />
            <span class="truncate">{{ t(spec.name) }}</span>
          </CardTitle>
          <CardDescription>
            {{ specId === 'us' ? t('2 × 2 in') : t('{width} × {height} mm', { width: spec.widthMm, height: spec.heightMm }) }}
            · {{ t('Drag the photo to move it') }}
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset">
              <RotateCcw />
              {{ t('New photo') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <div class="flex justify-center">
            <div
              class="relative w-full max-w-sm cursor-grab touch-none select-none active:cursor-grabbing"
              @pointerdown="onPointerDown"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="onPointerUp"
            >
              <canvas ref="preview" class="block w-full rounded border shadow-sm" :aria-label="t('Your passport photo')" role="img" />
              <template v-if="showGuides">
                <div class="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-sky-500" :style="{ top: `${guides.top}%` }" />
                <div
                  class="pointer-events-none absolute inset-x-0 border-y-2 border-dashed border-sky-500 bg-sky-500/10"
                  :style="{ top: `${guides.chinFrom}%`, height: `${guides.chinTo - guides.chinFrom}%` }"
                />
                <div class="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-sky-500/60" />
              </template>
            </div>
          </div>
          <p v-if="showGuides" class="text-muted-foreground text-center text-xs">
            {{ t('Top of the head on the upper line, chin inside the band below.') }}
          </p>
        </CardContent>
      </Card>

      <Card class="self-start">
        <CardContent class="space-y-5">
          <OptionPicker v-if="!only" v-model="specId" :group="SPECS" />

          <div v-if="size" class="space-y-2 text-sm">
            <p class="flex items-start gap-1.5" :class="size.ok ? '' : 'text-destructive'">
              <CircleCheck v-if="size.ok" class="mt-0.5 size-4 shrink-0 text-green-600" />
              <CircleAlert v-else class="mt-0.5 size-4 shrink-0" />
              <span>{{ t('Head: {size} mm (allowed {min}–{max} mm)', { size: mm(size.mm), min: spec.headMm[0], max: spec.headMm[1] }) }}</span>
            </p>
            <p v-if="faceCount > 1" class="text-muted-foreground flex items-start gap-1.5">
              <CircleAlert class="mt-0.5 size-4 shrink-0" />
              {{ t('More than one face was found: the largest is used. Only you should be in the photo.') }}
            </p>
            <p v-if="crownGuessed" class="text-muted-foreground flex items-start gap-1.5">
              <CircleAlert class="mt-0.5 size-4 shrink-0" />
              {{ t('The top of your head couldn\'t be found, so it was estimated. Line it up with the upper line.') }}
            </p>
            <p v-if="!fills" class="text-destructive flex items-start gap-1.5">
              <CircleAlert class="mt-0.5 size-4 shrink-0" />
              {{ t('Your photo doesn\'t fill the whole frame (the white area). Make it bigger or move it, or use a photo with more space around you.') }}
            </p>
            <p v-if="blurry" class="text-muted-foreground flex items-start gap-1.5">
              <CircleAlert class="mt-0.5 size-4 shrink-0" />
              {{ t('Your photo is small for this size, so it may look soft. A closer or sharper photo works better.') }}
            </p>
          </div>

          <div class="space-y-3">
            <label class="block space-y-1 text-sm">
              <span class="flex justify-between font-semibold">{{ t('Size') }} <span class="text-muted-foreground font-normal tabular-nums">{{ Math.round(adjust.zoom * 100) }}%</span></span>
              <input v-model.number="adjust.zoom" type="range" min="0.8" max="1.25" step="0.01" class="accent-primary w-full">
            </label>
            <label class="block space-y-1 text-sm">
              <span class="flex justify-between font-semibold">{{ t('Straighten') }} <span class="text-muted-foreground font-normal tabular-nums">{{ adjust.rotate }}°</span></span>
              <input v-model.number="adjust.rotate" type="range" min="-10" max="10" step="0.5" class="accent-primary w-full">
            </label>
            <label class="block space-y-1 text-sm">
              <span class="flex justify-between font-semibold">{{ t('Up and down') }} <span class="text-muted-foreground font-normal tabular-nums">{{ t('{size} mm', { size: mm(adjust.moveYMm) }) }}</span></span>
              <input v-model.number="adjust.moveYMm" type="range" min="-10" max="10" step="0.1" class="accent-primary w-full">
            </label>
            <label class="block space-y-1 text-sm">
              <span class="flex justify-between font-semibold">{{ t('Left and right') }} <span class="text-muted-foreground font-normal tabular-nums">{{ t('{size} mm', { size: mm(adjust.moveXMm) }) }}</span></span>
              <input v-model.number="adjust.moveXMm" type="range" min="-10" max="10" step="0.1" class="accent-primary w-full">
            </label>
            <div class="flex items-center justify-between gap-2">
              <label class="flex items-center gap-2 text-sm">
                <input v-model="showGuides" type="checkbox" class="accent-primary">
                {{ t('Show guides') }}
              </label>
              <Button variant="ghost" size="sm" @click="resetAdjustment">{{ t('Reset') }}</Button>
            </div>
          </div>

          <Button v-if="!result" class="w-full" @click="save">
            <Download />
            {{ t('Create photo') }}
          </Button>
          <template v-else>
            <div class="space-y-2">
              <h3 class="text-sm font-semibold">
                {{ t('For an online application') }}
              </h3>
              <p class="text-sm">
                <span class="font-medium break-all">{{ result.photo.name }}</span><br>
                <span class="text-muted-foreground">{{ t('{width} × {height} px', photoPixels(spec)) }} · {{ formatSize(result.photo.size) }}</span>
              </p>
              <Button as-child class="w-full">
                <a :href="result.photo.url" :download="result.photo.name">
                  <Download />
                  {{ t('Download photo') }}
                </a>
              </Button>
            </div>
            <div class="space-y-2 border-t pt-4">
              <h3 class="text-sm font-semibold">
                {{ t('To print') }}
              </h3>
              <img :src="result.sheet.url" :alt="t('Print sheet with {count} copies of your photo', { count: layout.copies.length })" class="w-full rounded border">
              <p class="text-muted-foreground text-sm">
                {{ t('{count} copies on a {size} print · {fileSize}', { count: layout.copies.length, size: t(spec.sheet.name), fileSize: formatSize(result.sheet.size) }) }}
              </p>
              <Button as-child variant="outline" class="w-full">
                <a :href="result.sheet.url" :download="result.sheet.name">
                  <Printer />
                  {{ t('Download print sheet') }}
                </a>
              </Button>
              <p class="text-muted-foreground text-xs">
                {{ t('Order it as a {size} print from a pharmacy or photo lab, on photo paper and at full size, with no cropping or borders added. Then cut along the grey lines.', { size: t(spec.sheet.name) }) }}
              </p>
            </div>
          </template>
          <p class="text-muted-foreground text-xs">
            {{ t('Officials also check your expression, lighting and glasses, and how recent the photo is.') }}
            <a :href="spec.source" target="_blank" rel="noopener" class="underline underline-offset-2">{{ t('Read the official rules') }}</a>
          </p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
