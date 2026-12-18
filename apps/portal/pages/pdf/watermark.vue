<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Download, FileText, ImagePlus, LoaderCircle, RotateCcw, ShieldCheck, Stamp, X } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import { formatSize } from '@/lib/imageProcess'
import { parsePageRanges } from '@/lib/pageRanges'
import { PdfEditError } from '@/lib/pdfEdit'
import { openPdf, PdfRenderError, renderThumbnail } from '@/lib/pdfRender'
import {
  addWatermark,
  measureText,
  planWatermark,
  type Rgb,
  TEXT_MAX_LENGTH,
  type TextMetrics,
  type WatermarkImage,
  type WatermarkLayout,
  type WatermarkSize,
} from '@/lib/pdfWatermark'

useToolSeo('/pdf/watermark')

const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

// Everything runs in the browser, so the limits are about memory, not uploads
const MAX_FILE_SIZE = 200 * 1024 * 1024
const MAX_IMAGE_SIZE = 10 * 1024 * 1024

type Kind = 'text' | 'image'
const COLORS: { label: string, value: Rgb, css: string }[] = [
  { label: t('Grey'), value: [0.5, 0.5, 0.5], css: '#808080' },
  { label: t('Red'), value: [0.8, 0.1, 0.1], css: '#cc1a1a' },
  { label: t('Blue'), value: [0.1, 0.3, 0.75], css: '#1a4dbf' },
  { label: t('Black'), value: [0, 0, 0], css: '#000000' },
]
const SIZES: { value: WatermarkSize, label: string }[] = [
  { value: 'small', label: t('Small') },
  { value: 'medium', label: t('Medium|size') },
  { value: 'large', label: t('Large') },
]

const file = ref<File | null>(null)
const pdf = shallowRef<PDFDocumentProxy | null>(null)
const opening = ref(false)
const kind = ref<Kind>('text')
const text = ref('CONFIDENTIAL')
const metrics = ref<TextMetrics | null>(null)
const textError = ref<string | null>(null)
const image = shallowRef<(WatermarkImage & { url: string, name: string }) | null>(null)
const color = ref(0)
const opacity = ref(30)
const angle = ref(45)
const size = ref<WatermarkSize>('medium')
const layout = ref<WatermarkLayout>('center')
const allPages = ref(true)
const ranges = ref('')
const preview = ref<{ page: number, url: string, width: number, height: number } | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
const saving = ref(false)
const error = ref<string | null>(null)

const pageCount = computed(() => pdf.value?.numPages ?? 0)
const selection = computed(() => parsePageRanges(allPages.value ? '' : ranges.value, pageCount.value))
const pages = computed(() => selection.value.pages ?? [])
const fileName = computed(() => `${file.value?.name.replace(/\.[^.]+$/, '') || 'document'}-watermarked.pdf`)
const ready = computed(() => kind.value === 'image' ? !!image.value : !!text.value.trim() && !textError.value)

// What the watermark looks like on the preview page, laid out exactly as in the PDF
const previewPlan = computed(() => {
  if (!preview.value || !ready.value)
    return null
  const item = kind.value === 'image'
    ? { aspect: image.value!.width / image.value!.height }
    : metrics.value && { aspect: metrics.value.width / metrics.value.capHeight, textWidth: metrics.value.width }
  if (!item)
    return null
  const { width, height } = preview.value
  const plan = planWatermark(width, height, item, { angle: angle.value, size: size.value, layout: layout.value })
  return {
    ...plan,
    // SVG y runs downwards, and turns clockwise
    transforms: plan.placements.map(p => `translate(${p.x} ${height - p.y}) rotate(${-angle.value})`),
  }
})

watch(text, async (value) => {
  const trimmed = value.trim()
  if (!trimmed) {
    metrics.value = null
    textError.value = null
    return
  }
  const measured = await measureText(trimmed)
  if (value !== text.value)
    return // typed on meanwhile
  if ('error' in measured) {
    metrics.value = null
    textError.value = measured.error
  }
  else {
    metrics.value = measured
    textError.value = null
  }
}, { immediate: true })

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

watch([kind, text, image, color, opacity, angle, size, layout, allPages, ranges], clearResult)

let previewRun = 0
async function updatePreview() {
  const first = pages.value[0]
  if (!pdf.value || !first || preview.value?.page === first)
    return
  const run = ++previewRun
  try {
    const page = await pdf.value.getPage(first)
    const { width, height } = page.getViewport({ scale: 1 })
    const thumbnail = await renderThumbnail(pdf.value, first, 600)
    if (run !== previewRun)
      return
    if (preview.value)
      URL.revokeObjectURL(preview.value.url)
    preview.value = { page: first, url: URL.createObjectURL(thumbnail.blob), width, height }
  }
  catch {
    // No preview is fine: the watermark is still added
  }
}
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

function clearImage() {
  if (image.value)
    URL.revokeObjectURL(image.value.url)
  image.value = null
}

async function onImage(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = '' // so the same file can be picked again
  if (!picked)
    return
  if (picked.type !== 'image/png' && picked.type !== 'image/jpeg') {
    error.value = t('Use a PNG or JPG image. A PNG with a transparent background looks best.')
    return
  }
  if (picked.size > MAX_IMAGE_SIZE) {
    error.value = t('The image is too large; the limit is {size}.', { size: formatSize(MAX_IMAGE_SIZE) })
    return
  }
  try {
    const bitmap = await createImageBitmap(picked)
    const { width, height } = bitmap
    bitmap.close()
    clearImage()
    image.value = { bytes: await picked.arrayBuffer(), type: picked.type, width, height, url: URL.createObjectURL(picked), name: picked.name }
    error.value = null
  }
  catch {
    error.value = t('Could not read this image.')
  }
}

async function save() {
  if (!file.value || !pages.value.length || !ready.value)
    return
  saving.value = true
  error.value = null
  clearResult()
  try {
    const blob = await addWatermark(file.value, {
      text: text.value,
      image: kind.value === 'image' ? image.value : null,
      color: COLORS[color.value]!.value,
      opacity: opacity.value / 100,
      angle: angle.value,
      size: size.value,
      layout: layout.value,
      pages: pages.value,
    })
    result.value = { url: URL.createObjectURL(blob), size: blob.size }
  }
  catch (err: any) {
    error.value = err instanceof PdfEditError ? err.message : t('Could not add the watermark to this PDF.')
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
  allPages.value = true
  ranges.value = ''
}

onBeforeUnmount(() => {
  reset()
  clearImage()
})
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Stamp class="size-7" />
        {{ t('Watermark PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Stamp text like "CONFIDENTIAL" or "DRAFT", or your logo, across the pages of a PDF. Choose the size, angle, colour and transparency, once in the middle or repeated over the page. It all happens in your browser, so your PDF is never uploaded.') }}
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
              class="h-auto max-h-[32rem] w-auto max-w-full overflow-hidden bg-white shadow-sm"
              :style="{ aspectRatio: `${preview.width} / ${preview.height}` }"
              role="img"
              :aria-label="t('Preview of page {page} with the watermark', { page: preview.page })"
            >
              <image :href="preview.url" x="0" y="0" :width="preview.width" :height="preview.height" />
              <template v-if="previewPlan">
                <template v-if="kind === 'image' && image">
                  <image
                    v-for="(transform, i) in previewPlan.transforms"
                    :key="i"
                    :href="image.url"
                    :width="previewPlan.width"
                    :height="previewPlan.height"
                    :transform="`${transform} translate(0 ${-previewPlan.height})`"
                    :opacity="opacity / 100"
                    preserveAspectRatio="none"
                  />
                </template>
                <template v-else>
                  <text
                    v-for="(transform, i) in previewPlan.transforms"
                    :key="i"
                    :transform="transform"
                    :font-size="previewPlan.fontSize"
                    :textLength="previewPlan.width"
                    lengthAdjust="spacingAndGlyphs"
                    font-family="Helvetica, Arial, sans-serif"
                    font-weight="bold"
                    :fill="COLORS[color]!.css"
                    :fill-opacity="opacity / 100"
                  >{{ text.trim() }}</text>
                </template>
              </template>
            </svg>
          </div>
          <p v-if="preview" class="text-muted-foreground text-center text-xs">
            {{ t('Preview of page {page}.', { page: preview.page }) }}
          </p>
        </CardContent>
      </Card>

      <!-- Options -->
      <Card class="self-start">
        <CardContent class="space-y-5">
          <div role="radiogroup" :aria-label="t('Watermark type')" class="bg-muted grid grid-cols-2 gap-1 rounded-md p-1">
            <button
              v-for="option in (['text', 'image'] as const)"
              :key="option"
              type="button"
              role="radio"
              :aria-checked="kind === option"
              class="rounded px-2 py-1.5 text-sm font-medium transition-colors"
              :class="kind === option ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="kind = option"
            >
              {{ option === 'text' ? t('Text') : t('Image') }}
            </button>
          </div>

          <div v-if="kind === 'text'" class="space-y-2">
            <label for="watermark-text" class="text-sm font-semibold">{{ t('Text') }}</label>
            <input
              id="watermark-text"
              v-model="text"
              type="text"
              :maxlength="TEXT_MAX_LENGTH"
              :placeholder="t('e.g. CONFIDENTIAL')"
              class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
            >
            <p v-if="textError" class="text-destructive text-xs">{{ textError }}</p>
          </div>

          <div v-else class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Image') }}</h3>
            <div v-if="image" class="flex items-center gap-2 rounded-md border p-2">
              <img :src="image.url" alt="" class="bg-muted size-10 rounded object-contain">
              <span class="min-w-0 flex-1 truncate text-sm">{{ image.name }}</span>
              <Button variant="ghost" size="icon-xs" :aria-label="t('Remove image')" @click="clearImage">
                <X />
              </Button>
            </div>
            <label
              v-else
              class="hover:bg-accent/50 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed p-3 text-sm"
            >
              <ImagePlus class="size-4" />
              {{ t('Choose a PNG or JPG') }}
              <input type="file" accept="image/png,image/jpeg" class="sr-only" @change="onImage">
            </label>
            <p class="text-muted-foreground text-xs">{{ t('A PNG with a transparent background looks best.') }}</p>
          </div>

          <div class="space-y-2">
            <h3 id="layout-label" class="text-sm font-semibold">{{ t('Placement') }}</h3>
            <div role="radiogroup" aria-labelledby="layout-label" class="grid grid-cols-2 gap-1.5">
              <button
                v-for="option in ([['center', 'Once, in the middle'], ['tile', 'Repeated']] as const)"
                :key="option[0]"
                type="button"
                role="radio"
                :aria-checked="layout === option[0]"
                class="rounded-md border px-2 py-1.5 text-sm transition-colors"
                :class="layout === option[0] ? 'border-primary bg-accent font-medium' : 'hover:bg-accent/50'"
                @click="layout = option[0]"
              >
                {{ option[1] }}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-2">
              <h3 id="angle-label" class="text-sm font-semibold">{{ t('Angle') }}</h3>
              <div role="radiogroup" aria-labelledby="angle-label" class="space-y-1.5">
                <label v-for="option in ([[45, 'Diagonal'], [0, 'Level']] as const)" :key="option[0]" class="flex items-center gap-2 text-sm">
                  <input v-model="angle" type="radio" :value="option[0]" class="accent-primary">
                  {{ option[1] }}
                </label>
              </div>
            </div>
            <div class="space-y-2">
              <h3 id="size-label" class="text-sm font-semibold">{{ t('Size') }}</h3>
              <div role="radiogroup" aria-labelledby="size-label" class="space-y-1.5">
                <label v-for="option in SIZES" :key="option.value" class="flex items-center gap-2 text-sm">
                  <input v-model="size" type="radio" :value="option.value" class="accent-primary">
                  {{ option.label }}
                </label>
              </div>
            </div>
          </div>

          <div v-if="kind === 'text'" class="space-y-2">
            <h3 id="color-label" class="text-sm font-semibold">{{ t('Colour') }}</h3>
            <div role="radiogroup" aria-labelledby="color-label" class="flex gap-2">
              <button
                v-for="(option, i) in COLORS"
                :key="option.label"
                type="button"
                role="radio"
                :aria-checked="color === i"
                :aria-label="option.label"
                :title="option.label"
                class="size-8 rounded-full border-2 transition-shadow"
                :class="color === i ? 'border-background ring-primary ring-2' : 'border-transparent'"
                :style="{ backgroundColor: option.css }"
                @click="color = i"
              />
            </div>
          </div>

          <div class="space-y-2">
            <label for="opacity" class="flex justify-between text-sm font-semibold">
              {{ t('Transparency') }}
              <span class="text-muted-foreground font-normal tabular-nums">{{ t('{opacity}% visible', { opacity }) }}</span>
            </label>
            <input id="opacity" v-model.number="opacity" type="range" min="10" max="100" step="5" class="accent-primary w-full">
          </div>

          <div class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Pages') }}</h3>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="allPages" type="radio" :value="true" class="accent-primary">
              {{ t('All {pageCount} pages', { pageCount }) }}
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="allPages" type="radio" :value="false" class="accent-primary">
              {{ t('Choose pages') }}
            </label>
            <template v-if="!allPages">
              <input
                v-model="ranges"
                type="text"
                inputmode="numeric"
                placeholder="e.g. 1-3, 5"
                :aria-label="t('Pages to watermark')"
                class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
              >
              <p class="text-xs" :class="ranges.trim() && selection.error ? 'text-destructive' : 'text-muted-foreground'">
                {{ ranges.trim() && selection.error ? selection.error : t('Separate with commas. "8-" means page 8 to the end.') }}
              </p>
            </template>
          </div>

          <Button v-if="!result" class="w-full" :disabled="saving || !pages.length || !ready" @click="save">
            <LoaderCircle v-if="saving" class="animate-spin" />
            {{ saving ? t('Adding the watermark…') : t('Watermark {count} {pages}', { count: pages.length, pages: pages.length === 1 ? t('page') : t('pages') }) }}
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
