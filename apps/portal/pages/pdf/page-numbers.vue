<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Download, FileText, Hash, LoaderCircle, RotateCcw, ShieldCheck } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import { formatSize } from '@/lib/imageProcess'
import { parsePageRanges } from '@/lib/pageRanges'
import {
  addPageNumbers,
  labelPosition,
  type NumberFormat,
  type NumberPosition,
  numberLabel,
  pageLabels,
  pageMargin,
} from '@/lib/pdfPageNumbers'
import { PdfEditError } from '@/lib/pdfEdit'
import { openPdf, PdfRenderError, renderThumbnail } from '@/lib/pdfRender'

useToolSeo('/pdf/page-numbers')

const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

// Everything runs in the browser, so the limit is about memory, not uploads
const MAX_FILE_SIZE = 200 * 1024 * 1024

const POSITIONS: { value: NumberPosition, label: string }[] = [
  { value: 'top-left', label: t('Top left') },
  { value: 'top-center', label: t('Top center') },
  { value: 'top-right', label: t('Top right') },
  { value: 'bottom-left', label: t('Bottom left') },
  { value: 'bottom-center', label: t('Bottom center') },
  { value: 'bottom-right', label: t('Bottom right') },
]
const FORMATS: NumberFormat[] = ['n', 'page-n', 'n-of-total', 'page-n-of-total']
const SIZES = [
  { value: 9, label: t('Small') },
  { value: 11, label: t('Medium|size') },
  { value: 14, label: t('Large') },
]
type Which = 'all' | 'skip-first' | 'custom'

const file = ref<File | null>(null)
const pdf = shallowRef<PDFDocumentProxy | null>(null)
const opening = ref(false)
const position = ref<NumberPosition>('bottom-center')
const format = ref<NumberFormat>('n')
const size = ref(11)
const which = ref<Which>('all')
const ranges = ref('')
const start = ref(1)
const preview = ref<{ page: number, url: string, width: number, height: number } | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
const saving = ref(false)
const error = ref<string | null>(null)

const pageCount = computed(() => pdf.value?.numPages ?? 0)
const selection = computed(() => {
  if (which.value === 'all')
    return parsePageRanges('', pageCount.value)
  if (which.value === 'skip-first')
    return pageCount.value > 1 ? { pages: Array.from({ length: pageCount.value - 1 }, (_, i) => i + 2) } : { error: t('This PDF has only one page.') }
  return parsePageRanges(ranges.value, pageCount.value)
})
const pages = computed(() => selection.value.pages ?? [])
const startNumber = computed(() => Math.max(0, Math.floor(Number(start.value) || 0)))
const fileName = computed(() => `${file.value?.name.replace(/\.[^.]+$/, '') || 'document'}-numbered.pdf`)
// Each format shown as it would read on the first numbered page
const formats = computed(() => {
  const total = startNumber.value + Math.max(pages.value.length, 1) - 1
  return FORMATS.map(value => ({ value, example: numberLabel(value, startNumber.value, total) }))
})

// The first numbered page, with its number where it will go
const previewLabel = computed(() => {
  if (!preview.value)
    return null
  const label = pageLabels({ format: format.value, pages: pages.value, start: startNumber.value }).get(preview.value.page)
  if (!label)
    return null
  const { width, height } = preview.value
  const margin = pageMargin(width, height)
  const { y } = labelPosition(position.value, width, height, 0, size.value)
  const horizontal = position.value.split('-')[1]
  const [x, anchor] = horizontal === 'left' ? [margin, 'start'] : horizontal === 'right' ? [width - margin, 'end'] : [width / 2, 'middle']
  return { text: label, x, y: height - y, anchor } // SVG y runs downwards
})

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

let previewRun = 0
async function updatePreview() {
  const first = pages.value[0]
  if (!pdf.value || !first)
    return
  if (preview.value?.page === first)
    return
  const run = ++previewRun
  try {
    const page = await pdf.value.getPage(first)
    const { width, height } = page.getViewport({ scale: 1 })
    const image = await renderThumbnail(pdf.value, first, 600)
    if (run !== previewRun)
      return
    if (preview.value)
      URL.revokeObjectURL(preview.value.url)
    preview.value = { page: first, url: URL.createObjectURL(image.blob), width, height }
  }
  catch {
    // No preview is fine: the numbers are still added
  }
}

watch([position, format, size, which, ranges, start], clearResult)
watch(() => pages.value[0], updatePreview)

async function onSelect(selected: File) {
  reset()
  file.value = selected
  opening.value = true
  try {
    pdf.value = await openPdf(selected, pdfjsAssets)
    await updatePreview()
  }
  catch (err: any) {
    error.value = err instanceof PdfRenderError ? err.message : t('Could not open this PDF.')
    file.value = null
  }
  finally {
    opening.value = false
  }
}

async function save() {
  if (!file.value || !pages.value.length)
    return
  saving.value = true
  error.value = null
  clearResult()
  try {
    const blob = await addPageNumbers(file.value, {
      position: position.value,
      format: format.value,
      size: size.value,
      pages: pages.value,
      start: startNumber.value,
    })
    result.value = { url: URL.createObjectURL(blob), size: blob.size }
  }
  catch (err: any) {
    error.value = err instanceof PdfEditError ? err.message : t('Could not add page numbers to this PDF.')
  }
  finally {
    saving.value = false
  }
}

function reset() {
  clearResult()
  previewRun++
  if (preview.value)
    URL.revokeObjectURL(preview.value.url)
  preview.value = null
  void pdf.value?.loadingTask.destroy()
  pdf.value = null
  file.value = null
  error.value = null
  which.value = 'all'
  ranges.value = ''
  start.value = 1
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Hash class="size-7" />
        {{ t('Add Page Numbers to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Number the pages of a PDF: choose where the numbers go, how they look, and which pages get them. Skip a cover page or start from any number. It all happens in your browser, so your PDF is never uploaded.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!pdf">
      <div v-if="opening" class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-sm">
        <LoaderCircle class="size-4 animate-spin" />
        {{ t('Opening {name}…', { name: file?.name }) }}
      </div>
      <FileDropzone
        v-else
        :accept="['application/pdf']"
        :max-size="MAX_FILE_SIZE"
        :hint="t('PDF · up to {size}', { size: formatSize(MAX_FILE_SIZE) })"
        @select="onSelect"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
        <ShieldCheck class="size-4" />
        {{ t('Your PDF is changed on your device and never uploaded.') }}
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <!-- Preview -->
      <Card>
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <FileText class="size-4 shrink-0" />
            <span class="truncate">{{ file?.name }}</span>
          </CardTitle>
          <CardDescription>
            {{ pageCount }} {{ pageCount === 1 ? t('page') : t('pages') }} · {{ formatSize(file?.size ?? 0) }}
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset">
              <RotateCcw />
              {{ t('New PDF') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <div v-if="preview" class="bg-muted flex justify-center rounded-lg p-4">
            <svg
              :viewBox="`0 0 ${preview.width} ${preview.height}`"
              class="h-auto max-h-[32rem] w-auto max-w-full bg-white shadow-sm"
              :style="{ aspectRatio: `${preview.width} / ${preview.height}` }"
              role="img"
              :aria-label="t('Preview of page {page}{text}', { page: preview.page, text: previewLabel ? t(' with its number, {text}', { text: previewLabel.text }) : '' })"
            >
              <image :href="preview.url" x="0" y="0" :width="preview.width" :height="preview.height" />
              <text
                v-if="previewLabel"
                :x="previewLabel.x"
                :y="previewLabel.y"
                :text-anchor="previewLabel.anchor"
                :font-size="size"
                font-family="Helvetica, Arial, sans-serif"
                fill="#262626"
              >{{ previewLabel.text }}</text>
            </svg>
          </div>
          <p v-if="preview" class="text-muted-foreground text-center text-xs">
            {{ t('Preview of page {page}, the first page that gets a number.', { page: preview.page }) }}
          </p>
        </CardContent>
      </Card>

      <!-- Options -->
      <Card class="self-start">
        <CardContent class="space-y-5">
          <div class="space-y-2">
            <h3 id="position-label" class="text-sm font-semibold">{{ t('Position') }}</h3>
            <div role="radiogroup" aria-labelledby="position-label" class="grid w-40 grid-cols-3 gap-1.5 rounded-md border p-2">
              <button
                v-for="option in POSITIONS"
                :key="option.value"
                type="button"
                role="radio"
                :aria-checked="position === option.value"
                :aria-label="option.label"
                :title="option.label"
                class="flex h-8 items-center justify-center rounded transition-colors"
                :class="[
                  position === option.value ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-accent',
                  option.value.startsWith('bottom') ? 'mt-6' : '',
                ]"
                @click="position = option.value"
              >
                <span class="text-[10px] font-semibold">1</span>
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Format') }}</h3>
            <label v-for="option in formats" :key="option.value" class="flex items-center gap-2 text-sm">
              <input v-model="format" type="radio" :value="option.value" class="accent-primary">
              {{ option.example }}
            </label>
          </div>

          <div class="space-y-2">
            <h3 id="size-label" class="text-sm font-semibold">{{ t('Size') }}</h3>
            <div role="radiogroup" aria-labelledby="size-label" class="grid grid-cols-3 gap-1.5">
              <button
                v-for="option in SIZES"
                :key="option.value"
                type="button"
                role="radio"
                :aria-checked="size === option.value"
                class="rounded-md border px-2 py-1.5 text-sm transition-colors"
                :class="size === option.value ? 'border-primary bg-accent font-medium' : 'hover:bg-accent/50'"
                @click="size = option.value"
              >
                {{ option.label }}
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Pages') }}</h3>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="which" type="radio" value="all" class="accent-primary">
              {{ t('All {pageCount} pages', { pageCount }) }}
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="which" type="radio" value="skip-first" class="accent-primary">
              {{ t('Skip the first page (cover)') }}
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="which" type="radio" value="custom" class="accent-primary">
              {{ t('Choose pages') }}
            </label>
            <template v-if="which === 'custom'">
              <input
                v-model="ranges"
                type="text"
                inputmode="numeric"
                placeholder="e.g. 3-"
                :aria-label="t('Pages to number')"
                class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
              >
              <p class="text-xs" :class="ranges.trim() && selection.error ? 'text-destructive' : 'text-muted-foreground'">
                {{ ranges.trim() && selection.error ? selection.error : t('Separate with commas. "3-" means page 3 to the end.') }}
              </p>
            </template>
            <p v-else-if="selection.error" class="text-destructive text-xs">{{ selection.error }}</p>
          </div>

          <div class="space-y-2">
            <label for="start-number" class="block text-sm font-semibold">{{ t('Start at') }}</label>
            <input
              id="start-number"
              v-model.number="start"
              type="number"
              min="0"
              max="99999"
              class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-24 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
            >
            <p class="text-muted-foreground text-xs">{{ t('The number on the first numbered page.') }}</p>
          </div>

          <Button v-if="!result" class="w-full" :disabled="saving || !pages.length" @click="save">
            <LoaderCircle v-if="saving" class="animate-spin" />
            {{ saving ? t('Adding page numbers…') : t('Number {count} {pages}', { count: pages.length, pages: pages.length === 1 ? t('page') : t('pages') }) }}
          </Button>
          <template v-else>
            <p class="text-sm"><span class="font-medium">{{ fileName }}</span> · {{ formatSize(result.size) }}</p>
            <Button as-child class="w-full">
              <a :href="result.url" :download="fileName">
                <Download />
                {{ t('Download PDF') }}
              </a>
            </Button>
          </template>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
