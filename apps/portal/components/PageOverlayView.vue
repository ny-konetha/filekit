<script setup lang="ts">
import type { PageOverlay } from '@/composables/usePageOverlay'
import { t } from '@/lib/i18n'
import type { Box, OverlayImage, OverlayItem } from '@/lib/pdfOverlay'
import { ChevronLeft, ChevronRight, Download, FileText, LoaderCircle, Maximize2, Minimize2, RotateCcw, ShieldCheck, SlidersHorizontal, ZoomIn, ZoomOut } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatSize } from '@/lib/imageProcess'
import { byLayer } from '@/lib/pdfOverlay'

// The shared layout of Sign PDF, Edit PDF and Redact PDF: choose a PDF, then the page shown
// with what's placed on it, the tool's own controls (the slot) beside it, and
// saving below them.

const props = defineProps<{
  editor: PageOverlay
  images: OverlayImage[]
  /** What placed images are called, e.g. "Signature" */
  imageLabel: string
  privacyNote: string
  saveLabel: string
  savingLabel: string
  /** Shown under the save button while nothing is placed */
  emptyHint: string
  /** Dragging over the page with a mouse or pen draws a box */
  drawable?: boolean
}>()

const emit = defineEmits<{
  save: []
  /** An item was double-clicked */
  edit: [item: OverlayItem]
  /** A box was drawn on the page */
  draw: [box: Box]
}>()

// Everything runs in the browser, so the limit is about memory, not uploads
const MAX_FILE_SIZE = 200 * 1024 * 1024
const MIN_ZOOM = 0.5
const MAX_ZOOM = 4
const ZOOM_STEP = 1.25
/** Tallest the page is shown at 100% outside full screen (42rem) */
const NORMAL_HEIGHT = 672
/** The viewport's padding (p-4) */
const PAD = 16
const KIND_LABELS: Record<OverlayItem['kind'], string> = { text: t('Text'), image: t('Picture'), whiteout: t('White-out'), highlight: t('Highlight'), rect: t('Rectangle'), redact: t('Black box') }

const pageFrame = ref<HTMLElement | null>(null)
const viewport = ref<HTMLElement | null>(null)
const viewportSize = ref({ width: 0, height: 0 })
/** 1 = the whole page fits */
const zoom = ref(1)
const fullscreen = ref(false)
/** Full screen on small screens: the tools panel is open under the page */
const toolsOpen = ref(false)
const layered = computed(() => byLayer(props.editor.pageItems))

function label(item: OverlayItem): string {
  if (item.kind === 'text')
    return `${t('Text')}: ${item.text}`
  return item.kind === 'image' ? props.imageLabel : KIND_LABELS[item.kind]
}

// Screen pixels per PDF point, for dragging and drawing
function measureScale() {
  if (pageFrame.value && props.editor.shown)
    props.editor.scale = pageFrame.value.clientWidth / props.editor.shown.width
}
let observer: ResizeObserver | null = null
watch(pageFrame, (frame) => {
  observer?.disconnect()
  if (frame) {
    observer = new ResizeObserver(measureScale)
    observer.observe(frame)
  }
})
watch(() => props.editor.shown, () => nextTick(measureScale))

// ---------- Drawing a box ----------

const MIN_DRAWN = 4 // points: smaller is a click
let drawStart: { x: number, y: number } | null = null
const drawn = ref<Box | null>(null)

function pagePoint(event: PointerEvent) {
  const frame = pageFrame.value!.getBoundingClientRect()
  const { width, height } = props.editor.shown!
  return {
    x: Math.min(Math.max((event.clientX - frame.left) / frame.width, 0), 1) * width,
    y: Math.min(Math.max((event.clientY - frame.top) / frame.height, 0), 1) * height,
  }
}
function onPagePointerDown(event: PointerEvent) {
  props.editor.selectedId = null
  // A finger scrolls the page instead
  if (!props.drawable || event.pointerType === 'touch' || event.button !== 0)
    return
  drawStart = pagePoint(event)
  pageFrame.value!.setPointerCapture(event.pointerId)
}
function onPagePointerMove(event: PointerEvent) {
  if (!drawStart)
    return
  const { x, y } = pagePoint(event)
  drawn.value = { x: Math.min(x, drawStart.x), y: Math.min(y, drawStart.y), width: Math.abs(x - drawStart.x), height: Math.abs(y - drawStart.y) }
}
function onPagePointerUp() {
  if (drawStart && drawn.value && drawn.value.width >= MIN_DRAWN && drawn.value.height >= MIN_DRAWN)
    emit('draw', drawn.value)
  stopDrawing()
}
function stopDrawing() {
  drawStart = null
  drawn.value = null
}
watch(() => props.editor.shown, stopDrawing)

// ---------- Zoom ----------

let viewportObserver: ResizeObserver | null = null
watch(viewport, (element) => {
  viewportObserver?.disconnect()
  if (element) {
    viewportObserver = new ResizeObserver(() => {
      viewportSize.value = { width: element.clientWidth, height: element.clientHeight }
    })
    viewportObserver.observe(element)
  }
})

/** Page width at 100%: the whole page in view (in full screen, the whole screen) */
const fitWidth = computed(() => {
  const shown = props.editor.shown
  if (!shown || !viewportSize.value.width)
    return 0
  const height = (fullscreen.value ? viewportSize.value.height : NORMAL_HEIGHT) - 2 * PAD
  return Math.max(60, Math.min(viewportSize.value.width - 2 * PAD, height * (shown.width / shown.height)))
})
const frameWidth = computed(() => fitWidth.value * zoom.value)

// Ask for a page drawing sharp enough for the size it's shown at
watch([frameWidth, () => props.editor.shown?.width], ([width, pageWidth]) => {
  if (width && pageWidth)
    props.editor.wantedDpi = (width / pageWidth) * 72 * (window.devicePixelRatio || 1)
})

/** Zoom, keeping the point under `focus` (screen coordinates; default: the middle of the view) where it is. */
function setZoom(next: number, focus?: { x: number, y: number }) {
  const value = Math.min(Math.max(next, MIN_ZOOM), MAX_ZOOM)
  const view = viewport.value
  const frame = pageFrame.value
  if (!view || !frame || value === zoom.value) {
    zoom.value = value
    return
  }
  const box = view.getBoundingClientRect()
  const fx = focus ? focus.x - box.left : view.clientWidth / 2
  const fy = focus ? focus.y - box.top : view.clientHeight / 2
  // Where that point is on the page, as a share of the page
  const page = frame.getBoundingClientRect()
  const px = (box.left + fx - page.left) / page.width
  const py = (box.top + fy - page.top) / page.height
  zoom.value = value
  void nextTick(() => {
    view.scrollLeft = frame.offsetLeft + px * frame.offsetWidth - fx
    view.scrollTop = frame.offsetTop + py * frame.offsetHeight - fy
  })
}

// Pinch with two fingers; one finger still scrolls the page as usual
let pinch: { distance: number, zoom: number } | null = null
function touchGap(touches: TouchList) {
  const [a, b] = [touches[0]!, touches[1]!]
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
  }
}
function onTouchStart(event: TouchEvent) {
  if (event.touches.length === 2)
    pinch = { distance: touchGap(event.touches).distance, zoom: zoom.value }
}
function onTouchMove(event: TouchEvent) {
  if (!pinch || event.touches.length !== 2)
    return
  event.preventDefault() // stop the browser zooming the whole site
  const { distance, middle } = touchGap(event.touches)
  setZoom(pinch.zoom * (distance / pinch.distance), middle)
}
function onTouchEnd(event: TouchEvent) {
  if (event.touches.length < 2)
    pinch = null
}

// Trackpad pinch and Ctrl + mouse wheel
function onWheel(event: WheelEvent) {
  if (!event.ctrlKey)
    return
  event.preventDefault()
  // A mouse wheel notch (about 100) zooms about 25%; trackpad pinches send many small steps
  const step = Math.min(Math.max(-event.deltaY, -50), 50) * 0.005
  setZoom(zoom.value * Math.exp(step), { x: event.clientX, y: event.clientY })
}

// ---------- Full screen ----------

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape')
    fullscreen.value = false
}
watch(fullscreen, (on) => {
  zoom.value = 1
  toolsOpen.value = false
  document.documentElement.style.overflow = on ? 'hidden' : ''
  if (on)
    window.addEventListener('keydown', onKeydown)
  else
    window.removeEventListener('keydown', onKeydown)
})
// A new PDF starts at 100%, not in full screen
watch(() => props.editor.pdf, () => {
  fullscreen.value = false
  zoom.value = 1
})

function onEdit(item: OverlayItem) {
  // Editing happens in the tools panel: make sure it's showing
  toolsOpen.value = true
  emit('edit', item)
}

onBeforeUnmount(() => {
  observer?.disconnect()
  viewportObserver?.disconnect()
  window.removeEventListener('keydown', onKeydown)
  document.documentElement.style.overflow = ''
})
</script>

<template>
  <ErrorAlert v-if="editor.error" :message="editor.error" @dismiss="editor.error = null" />

  <template v-if="!editor.pdf">
    <div v-if="editor.opening" class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-sm">
      <LoaderCircle class="size-4 animate-spin" />
      {{ t('Opening {name}…', { name: editor.file?.name }) }}
    </div>
    <FileDropzone
      v-else
      :accept="['application/pdf']"
      :max-size="MAX_FILE_SIZE"
      :hint="t('PDF · up to {size}', { size: formatSize(MAX_FILE_SIZE) })"
      @select="editor.open"
      @error="message => (editor.error = message)"
    />
    <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
      <ShieldCheck class="size-4" />
      {{ privacyNote }}
    </p>
  </template>

  <div
    v-else
    :class="fullscreen ? 'bg-background fixed inset-0 z-[60] flex flex-col lg:grid lg:grid-cols-[1fr_22rem] lg:grid-rows-[minmax(0,1fr)]' : 'grid gap-6 lg:grid-cols-[1fr_20rem]'"
    :role="fullscreen ? 'dialog' : undefined"
    :aria-label="fullscreen ? t('Full screen editor') : undefined"
  >
    <!-- The page, with what's placed on it -->
    <Card
      class="min-w-0"
      :class="fullscreen ? 'min-h-0 flex-1 gap-2 rounded-none border-0 py-2 shadow-none' : ''"
    >
      <CardHeader v-if="!fullscreen">
        <CardTitle class="flex min-w-0 items-center gap-2">
          <FileText class="size-4 shrink-0" />
          <span class="truncate">{{ editor.file?.name }}</span>
        </CardTitle>
        <CardDescription>
          {{ editor.pageCount }} {{ editor.pageCount === 1 ? t('page') : t('pages') }} · {{ formatSize(editor.file?.size ?? 0) }}
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="sm" @click="editor.reset">
            <RotateCcw />
            {{ t('New PDF') }}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent class="space-y-3" :class="fullscreen ? 'flex min-h-0 flex-1 flex-col space-y-0 gap-2 px-2' : ''">
        <!-- Zoom and full screen -->
        <div class="flex items-center gap-1.5">
          <Button variant="outline" size="icon-sm" :aria-label="t('Zoom out')" :disabled="zoom <= MIN_ZOOM" @click="setZoom(zoom / ZOOM_STEP)">
            <ZoomOut />
          </Button>
          <Button variant="ghost" size="sm" class="w-16 tabular-nums" :aria-label="t('Zoom {zoom}%. Fit the page', { zoom: Math.round(zoom * 100) })" @click="setZoom(1)">
            {{ Math.round(zoom * 100) }}%
          </Button>
          <Button variant="outline" size="icon-sm" :aria-label="t('Zoom in')" :disabled="zoom >= MAX_ZOOM" @click="setZoom(zoom * ZOOM_STEP)">
            <ZoomIn />
          </Button>
          <Button
            v-if="fullscreen"
            :variant="toolsOpen ? 'secondary' : 'outline'"
            size="sm"
            class="ml-auto lg:hidden"
            :aria-expanded="toolsOpen"
            aria-controls="overlay-tools"
            @click="toolsOpen = !toolsOpen"
          >
            <SlidersHorizontal />
            {{ t('Tools') }}
          </Button>
          <Button v-if="fullscreen" class="max-lg:ml-0 lg:ml-auto" size="sm" @click="fullscreen = false">
            <Minimize2 />
            {{ t('Done') }}
          </Button>
          <Button v-else variant="outline" size="sm" class="ml-auto" @click="fullscreen = true">
            <Maximize2 />
            {{ t('Full screen') }}
          </Button>
        </div>

        <div class="relative" :class="fullscreen ? 'flex min-h-0 flex-1 flex-col' : ''">
        <div
          ref="viewport"
          class="bg-muted relative flex touch-pan-x touch-pan-y overflow-auto overscroll-contain rounded-lg p-4"
          :class="fullscreen ? 'min-h-0 flex-1' : 'max-h-[44rem]'"
          @pointerdown.self="editor.selectedId = null"
          @touchstart="onTouchStart"
          @touchmove="onTouchMove"
          @touchend="onTouchEnd"
          @touchcancel="onTouchEnd"
          @wheel="onWheel"
        >
          <div
            v-if="editor.shown && frameWidth"
            ref="pageFrame"
            class="relative m-auto shrink-0 bg-white shadow-sm"
            :class="drawable ? 'cursor-crosshair' : ''"
            :style="{ width: `${frameWidth}px`, aspectRatio: `${editor.shown.width} / ${editor.shown.height}` }"
            @pointerdown.self="onPagePointerDown"
            @pointermove="onPagePointerMove"
            @pointerup="onPagePointerUp"
            @pointercancel="stopDrawing"
          >
            <img :src="editor.shown.url" :alt="t('Page {page}', { page: editor.shown.page })" draggable="false" class="pointer-events-none size-full select-none">
            <PlacedItemBox
              v-for="item in layered"
              :key="item.id"
              :item="item"
              :page-width="editor.shown.width"
              :page-height="editor.shown.height"
              :scale="editor.scale"
              :selected="editor.selectedId === item.id"
              :label="label(item)"
              :keep-aspect="item.kind === 'image' || item.kind === 'text'"
              @select="editor.selectedId = item.id"
              @update="change => editor.updateItem(item.id, change)"
              @remove="editor.removeItem(item.id)"
              @edit="onEdit(item)"
            >
              <PlacedContent
                :item="item"
                :scale="editor.scale"
                :measure="editor.measure"
                :image-url="item.kind === 'image' ? images.find(image => image.id === item.imageId)?.url : undefined"
              />
            </PlacedItemBox>
            <div
              v-if="drawn"
              class="pointer-events-none absolute bg-black/50"
              :style="{ left: `${drawn.x * editor.scale}px`, top: `${drawn.y * editor.scale}px`, width: `${drawn.width * editor.scale}px`, height: `${drawn.height * editor.scale}px` }"
            />
          </div>
        </div>
        <div v-if="editor.rendering" class="bg-background/60 absolute inset-0 flex min-h-24 items-center justify-center rounded-lg">
          <LoaderCircle class="size-5 animate-spin" />
        </div>
        </div>

        <div v-if="editor.pageCount > 1" class="flex items-center justify-center gap-2">
          <Button variant="outline" size="icon-sm" :disabled="editor.pageNumber <= 1" :aria-label="t('Previous page')" @click="editor.pageNumber--">
            <ChevronLeft />
          </Button>
          <span class="text-sm tabular-nums">{{ t('Page {pageNumber} of {pageCount}', { pageNumber: editor.pageNumber, pageCount: editor.pageCount }) }}</span>
          <Button variant="outline" size="icon-sm" :disabled="editor.pageNumber >= editor.pageCount" :aria-label="t('Next page')" @click="editor.pageNumber++">
            <ChevronRight />
          </Button>
        </div>
        <p v-if="editor.itemsOnOtherPages && !fullscreen" class="text-muted-foreground text-center text-xs">
          {{ editor.itemsOnOtherPages === 1 ? t('1 more item on other pages.') : t('{count} more items on other pages.', { count: editor.itemsOnOtherPages }) }}
        </p>
        <p v-if="!fullscreen" class="text-muted-foreground text-center text-xs pointer-fine:hidden">
          {{ t('Pinch the page to zoom in. Drag with one finger to move around.') }}
        </p>
      </CardContent>
    </Card>

    <div
      id="overlay-tools"
      :class="fullscreen
        ? ['space-y-4 overflow-y-auto overscroll-contain border-t p-3 max-lg:max-h-[48vh] lg:border-t-0 lg:border-l', toolsOpen ? '' : 'max-lg:hidden']
        : 'space-y-6'"
    >
      <slot />

      <Card>
        <CardContent class="space-y-3">
          <Button v-if="!editor.result" class="w-full" :disabled="editor.saving || !editor.items.length || !!editor.textProblem" @click="emit('save')">
            <LoaderCircle v-if="editor.saving" class="animate-spin" />
            {{ editor.saving ? savingLabel : saveLabel }}
          </Button>
          <template v-else>
            <p class="text-sm"><span class="font-medium">{{ editor.fileName }}</span> · {{ formatSize(editor.result.size) }}</p>
            <Button as-child class="w-full">
              <a :href="editor.result.url" :download="editor.fileName">
                <Download />
                {{ t('Download PDF') }}
              </a>
            </Button>
          </template>
          <p v-if="editor.textProblem" class="text-destructive text-center text-xs">{{ editor.textProblem }}</p>
          <p v-else-if="!editor.items.length" class="text-muted-foreground text-center text-xs">{{ emptyHint }}</p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
