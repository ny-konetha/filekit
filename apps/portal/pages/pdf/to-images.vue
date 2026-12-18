<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { CircleAlert, Download, FileArchive, FileImage, FileText, LoaderCircle, RotateCcw, ShieldCheck } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import { formatSize } from '@/lib/imageProcess'
import { parsePageRanges } from '@/lib/pageRanges'
import { openPdf, type PageImageType, PdfRenderError, renderPage } from '@/lib/pdfRender'
import { downloadZip } from '@/lib/zip'

useToolSeo('/pdf/to-images')

const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

// Everything runs in the browser, so the limits are about memory, not uploads
const MAX_FILE_SIZE = 200 * 1024 * 1024
const MAX_PAGES = 100 // per conversion

const FORMATS: OptionGroup = {
  name: 'format',
  label: t('Image format'),
  options: [
    { value: 'image/jpeg', label: 'JPG', hint: t('Smaller files. Best for scans and photos.') },
    { value: 'image/png', label: 'PNG', hint: t('Lossless. Best for text and drawings; larger files.') },
  ],
}
const RESOLUTIONS: OptionGroup = {
  name: 'dpi',
  label: t('Resolution'),
  options: [
    { value: '72', label: t('Low (72 DPI)'), hint: t('Small previews and thumbnails') },
    { value: '150', label: t('Standard (150 DPI)'), hint: t('Clear on screen, for documents and slides') },
    { value: '300', label: t('High (300 DPI)'), hint: t('Sharp for printing and zooming in; large files') },
  ],
}
const EXTENSIONS: Record<PageImageType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' }

interface Result {
  page: number
  name: string
  url: string
  blob: Blob
  width: number
  height: number
}

const file = ref<File | null>(null)
const pdf = shallowRef<PDFDocumentProxy | null>(null)
const opening = ref(false)
const format = ref('image/jpeg')
const dpi = ref('150')
const allPages = ref(true)
const ranges = ref('')
const results = ref<Result[]>([])
const running = ref(false)
const zipping = ref(false)
const failedPages = ref<number[]>([])
const reduced = ref(false)
const error = ref<string | null>(null)
let runId = 0

const pageCount = computed(() => pdf.value?.numPages ?? 0)
const selection = computed(() => parsePageRanges(allPages.value ? '' : ranges.value, pageCount.value))
const pages = computed(() => selection.value.pages ?? [])
const tooMany = computed(() => pages.value.length > MAX_PAGES)
const stem = computed(() => file.value?.name.replace(/\.[^.]+$/, '') || 'page')

function pageName(page: number) {
  const digits = String(pageCount.value).length
  return `${stem.value}-page-${String(page).padStart(digits, '0')}.${EXTENSIONS[format.value as PageImageType]}`
}

function clearResults() {
  runId++
  running.value = false
  for (const result of results.value)
    URL.revokeObjectURL(result.url)
  results.value = []
  failedPages.value = []
  reduced.value = false
}

// New settings: old images no longer match them
watch([format, dpi, allPages, ranges], clearResults)

async function onSelect(selected: File) {
  reset()
  file.value = selected
  opening.value = true
  try {
    pdf.value = await openPdf(selected, pdfjsAssets)
  }
  catch (err: any) {
    error.value = err instanceof PdfRenderError ? err.message : t('Could not open this PDF.')
    file.value = null
  }
  finally {
    opening.value = false
  }
}

async function convert() {
  if (!pdf.value || !pages.value.length || tooMany.value)
    return
  clearResults()
  const id = runId
  running.value = true
  error.value = null
  for (const page of pages.value) {
    try {
      const image = await renderPage(pdf.value, page, Number(dpi.value), format.value as PageImageType)
      if (id !== runId)
        return // settings changed or reset while rendering
      reduced.value ||= image.reduced
      results.value.push({ page, name: pageName(page), url: URL.createObjectURL(image.blob), blob: image.blob, width: image.width, height: image.height })
    }
    catch (err: any) {
      if (id !== runId)
        return
      failedPages.value.push(page)
      if (err instanceof PdfRenderError)
        error.value = err.message
    }
  }
  running.value = false
}

async function downloadAll() {
  zipping.value = true
  try {
    await downloadZip(results.value, `${stem.value}-images.zip`)
  }
  catch {
    error.value = t('Could not create the ZIP file. Download the images one by one instead.')
  }
  finally {
    zipping.value = false
  }
}

function reset() {
  clearResults()
  void pdf.value?.loadingTask.destroy()
  pdf.value = null
  file.value = null
  error.value = null
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileImage class="size-7" />
        {{ t('PDF to Images') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Save the pages of a PDF as JPG or PNG images, at the resolution you need. Convert every page or just the ones you choose. It all happens in your browser, so your PDF is never uploaded.') }}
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
        {{ t('Your PDF is converted on your device and never uploaded.') }}
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <!-- The PDF and its page images -->
      <Card>
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <FileText class="size-4 shrink-0" />
            <span class="truncate">{{ file?.name }}</span>
          </CardTitle>
          <CardDescription>
            {{ pageCount }} {{ pageCount === 1 ? t('page') : t('pages') }} · {{ formatSize(file?.size ?? 0) }}
            <template v-if="results.length && !running">
              · {{ results.length }} {{ results.length === 1 ? t('image') : t('images') }},
              {{ formatSize(results.reduce((sum, r) => sum + r.blob.size, 0)) }}
            </template>
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset">
              <RotateCcw />
              {{ t('New PDF') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <p v-if="!results.length && !running" class="text-muted-foreground py-10 text-center text-sm">
            {{ t('Choose the options, then convert. The page images appear here.') }}
          </p>
          <ol class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <li v-for="result in results" :key="result.page" class="bg-card overflow-hidden rounded-lg border">
              <div class="bg-muted aspect-[3/4]">
                <img :src="result.url" :alt="t('Page {page}', { page: result.page })" class="size-full object-contain" loading="lazy">
              </div>
              <div class="flex items-center gap-1 border-t p-1.5">
                <div class="min-w-0 flex-1 px-1">
                  <p class="text-xs font-medium">{{ t('Page {page}', { page: result.page }) }}</p>
                  <p class="text-muted-foreground truncate text-xs tabular-nums">
                    {{ result.width }} × {{ result.height }} · {{ formatSize(result.blob.size) }}
                  </p>
                </div>
                <Button as-child variant="ghost" size="icon-xs">
                  <a :href="result.url" :download="result.name" :aria-label="t('Download page {page}', { page: result.page })">
                    <Download />
                  </a>
                </Button>
              </div>
            </li>
            <li v-if="running" class="bg-muted text-muted-foreground flex aspect-[3/4] items-center justify-center rounded-lg border">
              <LoaderCircle class="size-5 animate-spin" />
            </li>
          </ol>
          <p v-if="failedPages.length" class="text-destructive flex items-center gap-1.5 text-sm">
            <CircleAlert class="size-4 shrink-0" />
            {{ failedPages.length === 1 ? t('Page {page} could not be converted.', { page: failedPages[0] }) : t('Pages {pages} could not be converted.', { pages: failedPages.join(', ') }) }}
          </p>
          <p v-if="reduced" class="text-muted-foreground text-xs">
            {{ t('Some pages are very large, so they were saved at a lower resolution to fit in your browser\'s memory.') }}
          </p>
        </CardContent>
      </Card>

      <!-- Options -->
      <Card class="self-start">
        <CardContent class="space-y-5">
          <OptionPicker v-model="format" :group="FORMATS" :disabled="running" />
          <OptionPicker v-model="dpi" :group="RESOLUTIONS" :disabled="running" />

          <div class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Pages') }}</h3>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="allPages" type="radio" :value="true" :disabled="running" class="accent-primary">
              {{ t('All {pageCount} pages', { pageCount }) }}
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="allPages" type="radio" :value="false" :disabled="running" class="accent-primary">
              {{ t('Choose pages') }}
            </label>
            <template v-if="!allPages">
              <input
                v-model="ranges"
                type="text"
                inputmode="numeric"
                placeholder="e.g. 1-3, 5, 8-"
                :aria-label="t('Pages to convert')"
                :disabled="running"
                class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
              >
              <p class="text-xs" :class="ranges.trim() && selection.error ? 'text-destructive' : 'text-muted-foreground'">
                {{ ranges.trim() && selection.error ? selection.error : t('Separate with commas. "8-" means page 8 to the end.') }}
              </p>
            </template>
            <p v-if="tooMany" class="text-destructive text-xs">
              {{ t('You can convert up to {max} pages at a time. Choose fewer pages.', { max: MAX_PAGES }) }}
            </p>
          </div>

          <Button class="w-full" :disabled="running || !pages.length || tooMany" @click="convert">
            <LoaderCircle v-if="running" class="animate-spin" />
            <template v-if="running">{{ t('Converting page {length} of {count}…', { length: results.length + failedPages.length + 1, count: pages.length }) }}</template>
            <template v-else>{{ pages.length === 1 ? t('Convert 1 page') : t('Convert {count} pages', { count: pages.length }) }}</template>
          </Button>
          <Button v-if="results.length > 1 && !running" variant="outline" class="w-full" :disabled="zipping" @click="downloadAll">
            <LoaderCircle v-if="zipping" class="animate-spin" />
            <FileArchive v-else />
            {{ t('Download all (ZIP)') }}
          </Button>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
