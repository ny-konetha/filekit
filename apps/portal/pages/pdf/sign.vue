<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, Copy, Minus, Plus, Download, FileText, LoaderCircle, PenLine, RotateCcw, ShieldCheck, Trash2, Type } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatSize } from '@/lib/imageProcess'
import { PdfEditError } from '@/lib/pdfEdit'
import { openPdf, PdfRenderError, renderPage } from '@/lib/pdfRender'
import { type PlacedItem, signPdf, TEXT_SIZE_RATIO, textWidthAt1 } from '@/lib/pdfSign'
import { INK_COLORS, type Signature } from '@/lib/signature'

useToolSeo('/pdf/sign')

const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

// Everything runs in the browser, so the limit is about memory, not uploads
const MAX_FILE_SIZE = 200 * 1024 * 1024
const TEXT_HEIGHT = 16 // points: a 12.8 pt font

const file = ref<File | null>(null)
const pdf = shallowRef<PDFDocumentProxy | null>(null)
const opening = ref(false)
const pageNumber = ref(1)
const shown = ref<{ page: number, url: string, width: number, height: number } | null>(null)
const rendering = ref(false)
const signatures = ref<Signature[]>([])
const items = ref<PlacedItem[]>([])
const selectedId = ref<number | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
const saving = ref(false)
const error = ref<string | null>(null)
const textError = ref<string | null>(null)
const pageFrame = ref<HTMLElement | null>(null)
const pixelsPerPoint = ref(1)
let nextItemId = 1

const pageCount = computed(() => pdf.value?.numPages ?? 0)
const pageItems = computed(() => items.value.filter(item => item.page === pageNumber.value))
const selected = computed(() => items.value.find(item => item.id === selectedId.value) ?? null)
const fileName = computed(() => `${file.value?.name.replace(/\.[^.]+$/, '') || 'document'}-signed.pdf`)
const itemsOnOtherPages = computed(() => items.value.length - pageItems.value.length)

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}
watch(items, clearResult, { deep: true })

// Screen pixels per PDF point, for text sizes and dragging
let observer: ResizeObserver | null = null
watch(pageFrame, (frame) => {
  observer?.disconnect()
  if (!frame)
    return
  observer = new ResizeObserver(() => {
    if (shown.value)
      pixelsPerPoint.value = frame.clientWidth / shown.value.width
  })
  observer.observe(frame)
})

let renderRun = 0
async function showPage(number: number) {
  if (!pdf.value)
    return
  const run = ++renderRun
  rendering.value = true
  try {
    const page = await pdf.value.getPage(number)
    const { width, height } = page.getViewport({ scale: 1 })
    const image = await renderPage(pdf.value, number, 130, 'image/jpeg', 0.85)
    if (run !== renderRun)
      return
    if (shown.value)
      URL.revokeObjectURL(shown.value.url)
    shown.value = { page: number, url: URL.createObjectURL(image.blob), width, height }
    await nextTick()
    if (pageFrame.value)
      pixelsPerPoint.value = pageFrame.value.clientWidth / width
  }
  catch (err: any) {
    if (run === renderRun)
      error.value = err instanceof PdfRenderError ? err.message : 'Could not show this page.'
  }
  finally {
    if (run === renderRun)
      rendering.value = false
  }
}
watch(pageNumber, (number) => {
  selectedId.value = null
  void showPage(number)
})

async function onSelect(selectedFile: File) {
  reset()
  file.value = selectedFile
  opening.value = true
  try {
    pdf.value = await openPdf(selectedFile, pdfjsAssets)
    pageNumber.value = 1
    await showPage(1)
  }
  catch (err: any) {
    error.value = err instanceof PdfRenderError ? err.message : 'Could not open this PDF.'
    file.value = null
  }
  finally {
    opening.value = false
  }
}

// ---------- Placing ----------

/** Put a signature in the middle of the page shown, about a third of its width. */
function placeSignature(signature: Signature) {
  if (!shown.value)
    return
  const { width: pageWidth, height: pageHeight } = shown.value
  let width = Math.min(180, pageWidth * 0.35)
  let height = width * (signature.height / signature.width)
  if (height > pageHeight * 0.2) {
    height = pageHeight * 0.2
    width = height * (signature.width / signature.height)
  }
  const item: PlacedItem = {
    id: nextItemId++,
    kind: 'signature',
    signatureId: signature.id,
    page: pageNumber.value,
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  }
  items.value.push(item)
  selectedId.value = item.id
}

function onCreate(signature: Signature) {
  signatures.value.push(signature)
  placeSignature(signature)
}

function forgetSignature(signature: Signature) {
  items.value = items.value.filter(item => item.kind !== 'signature' || item.signatureId !== signature.id)
  signatures.value = signatures.value.filter(s => s.id !== signature.id)
  URL.revokeObjectURL(signature.url)
}

/** Box width for text at this height. */
async function textBoxWidth(text: string, height: number): Promise<number | null> {
  const widthAt1 = await textWidthAt1(text || ' ')
  return widthAt1 === null ? null : Math.max(widthAt1 * height * TEXT_SIZE_RATIO, height * 0.5)
}

async function addText() {
  if (!shown.value)
    return
  const text = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn' } as Intl.DateTimeFormatOptions)
  const width = (await textBoxWidth(text, TEXT_HEIGHT)) ?? 120
  const item: PlacedItem = {
    id: nextItemId++,
    kind: 'text',
    text,
    color: INK_COLORS[0]!.css,
    page: pageNumber.value,
    x: (shown.value.width - width) / 2,
    y: shown.value.height / 2 + 40,
    width,
    height: TEXT_HEIGHT,
  }
  items.value.push(item)
  selectedId.value = item.id
}

function updateItem(id: number, change: Partial<PlacedItem>) {
  const item = items.value.find(i => i.id === id)
  if (item)
    Object.assign(item, change)
}

async function editText(value: string) {
  const item = selected.value
  if (!item || item.kind !== 'text')
    return
  item.text = value
  const width = await textBoxWidth(value, item.height)
  if (width === null) {
    textError.value = 'Text boxes can use English letters, numbers and common symbols. For other languages, type your text as a signature instead.'
    return
  }
  textError.value = null
  if (item.text === value && shown.value)
    item.width = Math.min(width, shown.value.width - item.x)
}

/** Size of the selected item, as a share of the page width. */
const sizePercent = computed(() => selected.value && shown.value ? Math.round((selected.value.width / shown.value.width) * 100) : 0)

/** Resize the selected item around its centre, keeping its shape and keeping it on the page. */
function resizeSelected(percent: number) {
  const item = selected.value
  if (!item || !shown.value)
    return
  const { width: pageWidth, height: pageHeight } = shown.value
  const aspect = item.width / item.height
  let width = Math.max((pageWidth * percent) / 100, 6 * aspect)
  width = Math.min(width, pageWidth, pageHeight * aspect)
  const height = width / aspect
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max)
  Object.assign(item, {
    x: clamp(item.x + (item.width - width) / 2, pageWidth - width),
    y: clamp(item.y + (item.height - height) / 2, pageHeight - height),
    width,
    height,
  })
}

function removeItem(id: number) {
  items.value = items.value.filter(item => item.id !== id)
  if (selectedId.value === id)
    selectedId.value = null
}

/** The selected item, at the same spot on every other page (initials on each page, say). */
async function copyToAllPages() {
  const item = selected.value
  if (!item || !pdf.value)
    return
  for (let page = 1; page <= pageCount.value; page++) {
    if (page === item.page)
      continue
    const view = (await pdf.value.getPage(page)).getViewport({ scale: 1 })
    // Same distance from the top-left corner, kept on the page if it's smaller
    items.value.push({
      ...item,
      id: nextItemId++,
      page,
      x: Math.min(item.x, Math.max(0, view.width - item.width)),
      y: Math.min(item.y, Math.max(0, view.height - item.height)),
    })
  }
}

// ---------- Saving ----------

async function save() {
  if (!file.value)
    return
  saving.value = true
  error.value = null
  clearResult()
  try {
    const blob = await signPdf(file.value, items.value, signatures.value)
    result.value = { url: URL.createObjectURL(blob), size: blob.size }
  }
  catch (err: any) {
    error.value = err instanceof PdfEditError ? err.message : 'Could not sign this PDF.'
  }
  finally {
    saving.value = false
  }
}

function reset() {
  clearResult()
  renderRun++
  if (shown.value)
    URL.revokeObjectURL(shown.value.url)
  shown.value = null
  void pdf.value?.loadingTask.destroy()
  pdf.value = null
  file.value = null
  items.value = []
  selectedId.value = null
  error.value = null
  textError.value = null
}

onBeforeUnmount(() => {
  observer?.disconnect()
  reset()
  for (const signature of signatures.value)
    URL.revokeObjectURL(signature.url)
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <PenLine class="size-7" />
        Sign PDF
      </h1>
      <p class="text-muted-foreground">
        Sign a PDF without printing it: draw your signature, type it, or use a photo of it, then place it anywhere on
        the pages. Add the date or initials too. It all happens in your browser, so your PDF and signature are never
        uploaded.
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!pdf">
      <div v-if="opening" class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-sm">
        <LoaderCircle class="size-4 animate-spin" />
        Opening {{ file?.name }}…
      </div>
      <FileDropzone
        v-else
        :accept="['application/pdf']"
        :max-size="MAX_FILE_SIZE"
        :hint="`PDF · up to ${formatSize(MAX_FILE_SIZE)}`"
        @select="onSelect"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
        <ShieldCheck class="size-4" />
        Your PDF and signature stay on your device and are never uploaded.
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <!-- The page, with what's placed on it -->
      <Card class="min-w-0">
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <FileText class="size-4 shrink-0" />
            <span class="truncate">{{ file?.name }}</span>
          </CardTitle>
          <CardDescription>
            {{ pageCount }} {{ pageCount === 1 ? 'page' : 'pages' }} · {{ formatSize(file?.size ?? 0) }}
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset">
              <RotateCcw />
              New PDF
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <div class="bg-muted relative rounded-lg p-4" @pointerdown.self="selectedId = null">
            <div
              v-if="shown"
              ref="pageFrame"
              class="relative mx-auto bg-white shadow-sm"
              :style="{ aspectRatio: `${shown.width} / ${shown.height}`, maxWidth: `min(100%, calc(42rem * ${shown.width} / ${shown.height}))` }"
              @pointerdown.self="selectedId = null"
            >
              <img :src="shown.url" :alt="`Page ${shown.page}`" draggable="false" class="pointer-events-none size-full select-none">
              <PlacedItemBox
                v-for="item in pageItems"
                :key="item.id"
                :item="item"
                :page-width="shown.width"
                :page-height="shown.height"
                :scale="pixelsPerPoint"
                :selected="selectedId === item.id"
                :image-url="item.kind === 'signature' ? signatures.find(s => s.id === item.signatureId)?.url : undefined"
                @select="selectedId = item.id"
                @update="change => updateItem(item.id, change)"
                @remove="removeItem(item.id)"
              />
            </div>
            <div v-if="rendering" class="bg-background/60 absolute inset-0 flex items-center justify-center rounded-lg">
              <LoaderCircle class="size-5 animate-spin" />
            </div>
          </div>

          <div v-if="pageCount > 1" class="flex items-center justify-center gap-2">
            <Button variant="outline" size="icon-sm" :disabled="pageNumber <= 1" aria-label="Previous page" @click="pageNumber--">
              <ChevronLeft />
            </Button>
            <span class="text-sm tabular-nums">Page {{ pageNumber }} of {{ pageCount }}</span>
            <Button variant="outline" size="icon-sm" :disabled="pageNumber >= pageCount" aria-label="Next page" @click="pageNumber++">
              <ChevronRight />
            </Button>
          </div>
          <p v-if="itemsOnOtherPages" class="text-muted-foreground text-center text-xs">
            {{ itemsOnOtherPages }} more {{ itemsOnOtherPages === 1 ? 'item' : 'items' }} on other pages.
          </p>
        </CardContent>
      </Card>

      <!-- Signatures and options -->
      <div class="space-y-6">
        <Card>
          <CardContent class="space-y-5">
            <SignatureMaker @create="onCreate" @error="message => (error = message)" />

            <div v-if="signatures.length" class="space-y-2">
              <h3 class="text-sm font-semibold">Your signatures</h3>
              <p class="text-muted-foreground text-xs">Click one to add it to page {{ pageNumber }} again.</p>
              <div class="grid grid-cols-2 gap-2">
                <div v-for="signature in signatures" :key="signature.id" class="group relative">
                  <button
                    type="button"
                    class="hover:border-primary flex h-16 w-full items-center justify-center rounded-md border bg-white p-2"
                    :aria-label="`Add this signature to page ${pageNumber}`"
                    @click="placeSignature(signature)"
                  >
                    <img :src="signature.url" alt="" class="max-h-full max-w-full">
                  </button>
                  <button
                    type="button"
                    class="bg-background absolute -top-2 -right-2 hidden size-6 items-center justify-center rounded-full border shadow group-hover:flex focus-visible:flex"
                    aria-label="Delete this signature"
                    @click="forgetSignature(signature)"
                  >
                    <Trash2 class="size-3" />
                  </button>
                </div>
              </div>
            </div>

            <Button variant="outline" class="w-full" @click="addText">
              <Type />
              Add date or text
            </Button>
          </CardContent>
        </Card>

        <Card v-if="selected">
          <CardContent class="space-y-3">
            <h3 class="text-sm font-semibold">{{ selected.kind === 'signature' ? 'Selected signature' : 'Selected text' }}</h3>
            <template v-if="selected.kind === 'text'">
              <input
                :value="selected.text"
                type="text"
                maxlength="80"
                aria-label="Text"
                class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
                @input="editText(($event.target as HTMLInputElement).value)"
              >
              <p v-if="textError" class="text-destructive text-xs">{{ textError }}</p>
              <div class="flex items-center gap-2">
                <span class="text-sm">Colour</span>
                <button
                  v-for="color in INK_COLORS"
                  :key="color.css"
                  type="button"
                  class="size-6 rounded-full border-2 transition-shadow"
                  :class="selected.color === color.css ? 'border-background ring-primary ring-2' : 'border-transparent'"
                  :style="{ backgroundColor: color.css }"
                  :aria-label="color.label"
                  :aria-pressed="selected.color === color.css"
                  @click="updateItem(selected.id, { color: color.css })"
                />
              </div>
            </template>
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-sm">
                <label for="item-size">Size</label>
                <span class="text-muted-foreground tabular-nums">{{ sizePercent }}% of page width</span>
              </div>
              <div class="flex items-center gap-2">
                <Button variant="outline" size="icon-sm" aria-label="Smaller" @click="resizeSelected(sizePercent * 0.9)">
                  <Minus />
                </Button>
                <input
                  id="item-size"
                  type="range"
                  min="3"
                  max="100"
                  :value="sizePercent"
                  class="accent-primary min-w-0 flex-1"
                  @input="resizeSelected(Number(($event.target as HTMLInputElement).value))"
                >
                <Button variant="outline" size="icon-sm" aria-label="Bigger" @click="resizeSelected(sizePercent * 1.1)">
                  <Plus />
                </Button>
              </div>
            </div>
            <p class="text-muted-foreground text-xs">Drag to move it, or drag a corner to resize it. Arrow keys move it too.</p>
            <div class="flex gap-2">
              <Button v-if="pageCount > 1" variant="outline" size="sm" class="flex-1" @click="copyToAllPages">
                <Copy />
                Copy to all pages
              </Button>
              <Button variant="outline" size="sm" class="flex-1" @click="removeItem(selected.id)">
                <Trash2 />
                Remove
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent class="space-y-3">
            <Button v-if="!result" class="w-full" :disabled="saving || !items.length" @click="save">
              <LoaderCircle v-if="saving" class="animate-spin" />
              {{ saving ? 'Signing…' : 'Sign and save PDF' }}
            </Button>
            <template v-else>
              <p class="text-sm"><span class="font-medium">{{ fileName }}</span> · {{ formatSize(result.size) }}</p>
              <Button as-child class="w-full">
                <a :href="result.url" :download="fileName">
                  <Download />
                  Download PDF
                </a>
              </Button>
            </template>
            <p v-if="!items.length" class="text-muted-foreground text-center text-xs">Make your signature above, then place it on the page.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>
</template>
