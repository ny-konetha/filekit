<script setup lang="ts">
import { Eraser, ImagePlus, LoaderCircle, PenLine } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { t } from '@/lib/i18n'
import { formatSize, IMAGE_ACCEPT, ImageProcessError } from '@/lib/imageProcess'
import {
  imageSignature,
  INK_COLORS,
  loadSignatureFont,
  type Signature,
  SIGNATURE_FONTS,
  signatureFromCanvas,
  typedSignature,
} from '@/lib/signature'

// Make a signature: draw it, type it, or upload a photo of it.

const emit = defineEmits<{
  create: [signature: Signature]
  error: [message: string]
}>()

type Mode = 'draw' | 'type' | 'upload'
const MODES: { value: Mode, label: string }[] = [
  { value: 'draw', label: t('Draw') },
  { value: 'type', label: t('Type') },
  { value: 'upload', label: t('Upload') },
]

const mode = ref<Mode>('draw')
const ink = ref(INK_COLORS[0]!.css)
const busy = ref(false)

// ---------- Draw ----------
type Point = [number, number]
const pad = ref<HTMLCanvasElement | null>(null)
const strokes = ref<Point[][]>([])
let drawing: Point[] | null = null

function padContext() {
  const canvas = pad.value!
  const ratio = window.devicePixelRatio || 1
  const { width, height } = canvas.getBoundingClientRect()
  if (canvas.width !== Math.round(width * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  const context = canvas.getContext('2d')!
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  return context
}

/** Smooth strokes: curves through the midpoints between recorded points. */
function drawStrokes(context: CanvasRenderingContext2D, list: Point[][], scale = 1) {
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = ink.value
  context.fillStyle = ink.value
  context.lineWidth = 2.6 * scale
  for (const stroke of list) {
    const [first] = stroke
    if (!first)
      continue
    if (stroke.length === 1) { // a dot
      context.beginPath()
      context.arc(first[0] * scale, first[1] * scale, 1.6 * scale, 0, Math.PI * 2)
      context.fill()
      continue
    }
    context.beginPath()
    context.moveTo(first[0] * scale, first[1] * scale)
    for (let i = 1; i < stroke.length - 1; i++) {
      const [x, y] = stroke[i]!
      const [nx, ny] = stroke[i + 1]!
      context.quadraticCurveTo(x * scale, y * scale, ((x + nx) / 2) * scale, ((y + ny) / 2) * scale)
    }
    const last = stroke.at(-1)!
    context.lineTo(last[0] * scale, last[1] * scale)
    context.stroke()
  }
}

function redraw() {
  if (!pad.value)
    return
  const context = padContext()
  context.clearRect(0, 0, pad.value.width, pad.value.height)
  drawStrokes(context, strokes.value)
}

function point(event: PointerEvent): Point {
  const box = pad.value!.getBoundingClientRect()
  return [event.clientX - box.left, event.clientY - box.top]
}

function onPadDown(event: PointerEvent) {
  if (event.button !== 0)
    return
  event.preventDefault()
  pad.value!.setPointerCapture(event.pointerId)
  drawing = [point(event)]
  strokes.value.push(drawing)
  redraw()
}

function onPadMove(event: PointerEvent) {
  if (!drawing)
    return
  for (const e of event.getCoalescedEvents?.() ?? [event])
    drawing.push(point(e))
  redraw()
}

function onPadUp() {
  drawing = null
}

function clearPad() {
  strokes.value = []
  redraw()
}

watch(ink, redraw)
watch(mode, async (value) => {
  if (value === 'draw') {
    await nextTick()
    redraw()
  }
})
onMounted(redraw)

async function createDrawn() {
  const box = pad.value!.getBoundingClientRect()
  // Drawn again three times larger, so the signature stays sharp when printed
  const scale = 3
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.width * scale)
  canvas.height = Math.round(box.height * scale)
  drawStrokes(canvas.getContext('2d', { willReadFrequently: true })!, strokes.value, scale)
  return signatureFromCanvas(canvas)
}

// ---------- Type ----------
const name = ref('')
const family = ref(SIGNATURE_FONTS[0]!.family)
const fontsReady = ref(false)
onMounted(async () => {
  await Promise.all(SIGNATURE_FONTS.map(font => loadSignatureFont(font.family))).catch(() => {})
  fontsReady.value = true
})

// ---------- Upload ----------
const MAX_PHOTO_SIZE = 20 * 1024 * 1024
const upload = shallowRef<File | null>(null)
const removeBackground = ref(true)
const uploadPreview = shallowRef<Signature | null>(null)

async function updateUploadPreview() {
  if (uploadPreview.value)
    URL.revokeObjectURL(uploadPreview.value.url)
  uploadPreview.value = null
  if (!upload.value)
    return
  try {
    uploadPreview.value = await imageSignature(upload.value, removeBackground.value)
    if (!uploadPreview.value)
      emit('error', 'No signature was found in this image. Use a photo of dark ink on light paper.')
  }
  catch (err: any) {
    emit('error', err instanceof ImageProcessError ? err.message : t('Could not read this image.'))
  }
}
watch([upload, removeBackground], updateUploadPreview)

function onUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0] ?? null
  input.value = ''
  if (chosen && chosen.size > MAX_PHOTO_SIZE) {
    emit('error', t('This photo is too big. Choose one up to {size}.', { size: formatSize(MAX_PHOTO_SIZE) }))
    return
  }
  upload.value = chosen
}

// ---------- Create ----------
const canCreate = computed(() => {
  if (mode.value === 'draw')
    return strokes.value.length > 0
  if (mode.value === 'type')
    return !!name.value.trim()
  return !!uploadPreview.value
})

async function create() {
  busy.value = true
  try {
    let signature: Signature | null = null
    if (mode.value === 'draw') {
      signature = await createDrawn()
      clearPad()
    }
    else if (mode.value === 'type') {
      signature = await typedSignature(name.value, family.value, ink.value)
    }
    else {
      signature = uploadPreview.value
      uploadPreview.value = null // handed over: the page owns it now
      upload.value = null
    }
    if (signature)
      emit('create', signature)
  }
  catch {
    emit('error', 'Could not create the signature.')
  }
  finally {
    busy.value = false
  }
}

onBeforeUnmount(() => {
  if (uploadPreview.value)
    URL.revokeObjectURL(uploadPreview.value.url)
})
</script>

<template>
  <div class="space-y-3">
    <div role="tablist" :aria-label="t('How to make your signature')" class="bg-muted grid grid-cols-3 gap-1 rounded-md p-1">
      <button
        v-for="option in MODES"
        :key="option.value"
        type="button"
        role="tab"
        :aria-selected="mode === option.value"
        class="rounded px-2 py-1.5 text-sm font-medium transition-colors"
        :class="mode === option.value ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'"
        @click="mode = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <!-- Draw -->
    <div v-show="mode === 'draw'" class="space-y-2">
      <div class="relative">
        <canvas
          ref="pad"
          class="h-36 w-full touch-none rounded-md border bg-white"
          :aria-label="t('Signature pad: draw your signature here')"
          @pointerdown="onPadDown"
          @pointermove="onPadMove"
          @pointerup="onPadUp"
          @pointercancel="onPadUp"
        />
        <span v-if="!strokes.length" class="text-muted-foreground pointer-events-none absolute inset-0 flex items-center justify-center text-sm">
          {{ t('Sign here with your mouse or finger') }}
        </span>
        <div class="pointer-events-none absolute inset-x-6 bottom-8 border-b border-dashed border-neutral-300" />
      </div>
      <Button variant="ghost" size="sm" :disabled="!strokes.length" @click="clearPad">
        <Eraser />
        {{ t('Clear') }}
      </Button>
    </div>

    <!-- Type -->
    <div v-if="mode === 'type'" class="space-y-2">
      <input
        v-model="name"
        type="text"
        maxlength="60"
        :placeholder="t('Your name')"
        :aria-label="t('Your name')"
        class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
      >
      <div role="radiogroup" :aria-label="t('Handwriting style')" class="space-y-1.5">
        <button
          v-for="font in SIGNATURE_FONTS"
          :key="font.family"
          type="button"
          role="radio"
          :aria-checked="family === font.family"
          :aria-label="font.family"
          class="flex h-14 w-full items-center overflow-hidden rounded-md border bg-white px-3 text-left text-3xl whitespace-nowrap transition-colors"
          :class="family === font.family ? 'border-primary ring-primary ring-1' : 'hover:border-primary/50'"
          :style="{ fontFamily: `'${font.family}', cursive`, color: ink, visibility: fontsReady ? 'visible' : 'hidden' }"
          @click="family = font.family"
        >
          {{ name.trim() || t('Your name') }}
        </button>
      </div>
    </div>

    <!-- Upload -->
    <div v-if="mode === 'upload'" class="space-y-2">
      <label class="hover:bg-accent/50 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed p-4 text-sm">
        <ImagePlus class="size-4" />
        {{ upload ? t('Choose another photo') : t('Choose a photo of your signature') }}
        <input type="file" :accept="IMAGE_ACCEPT.join(',')" class="sr-only" @change="onUpload">
      </label>
      <div
        v-if="uploadPreview"
        class="flex h-28 items-center justify-center rounded-md border p-2"
        style="background: repeating-conic-gradient(#f1f1f1 0% 25%, #fff 0% 50%) 0 0 / 16px 16px"
      >
        <img :src="uploadPreview.url" :alt="t('Your signature')" class="max-h-full max-w-full">
      </div>
      <label class="flex items-center gap-2 text-sm">
        <input v-model="removeBackground" type="checkbox" class="accent-primary">
        {{ t('Remove the paper background') }}
      </label>
      <p class="text-muted-foreground text-xs">{{ t('Sign on white paper with a dark pen and take a sharp, well-lit photo.') }}</p>
    </div>

    <div v-if="mode !== 'upload'" class="flex items-center gap-2">
      <span class="text-sm">{{ t('Ink') }}</span>
      <button
        v-for="color in INK_COLORS"
        :key="color.css"
        type="button"
        class="size-6 rounded-full border-2 transition-shadow"
        :class="ink === color.css ? 'border-background ring-primary ring-2' : 'border-transparent'"
        :style="{ backgroundColor: color.css }"
        :aria-label="t('{label} ink', { label: t(color.label) })"
        :aria-pressed="ink === color.css"
        @click="ink = color.css"
      />
    </div>

    <Button class="w-full" :disabled="!canCreate || busy" @click="create">
      <LoaderCircle v-if="busy" class="animate-spin" />
      <PenLine v-else />
      {{ t('Add signature') }}
    </Button>
  </div>
</template>
