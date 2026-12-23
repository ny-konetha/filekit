<script setup lang="ts">
import { FileSearch, LoaderCircle, RotateCcw, ScanText } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { MAX_UPLOAD_SIZE, blobApiErrorMessage, isAbortError, postFilesForJson } from '@/lib/api'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/extract-text')

// api-convert: reads the PDF's embedded text layer (fast, exact)
interface ConvertResponse {
  page_count: number
  has_selectable_text: boolean
  text: string
  pages: { page: number, text: string }[]
}

// api-ocr: renders each page and runs OCR (works on scans)
interface OcrResponse {
  page_count: number
  line_count: number
  has_text: boolean
  text: string
  pages: { page: number, text: string, lines: { confidence: number }[] }[]
}

interface Result {
  method: 'text' | 'ocr'
  text: string
  pages: { page: number, text: string }[]
  avgConfidence: number | null
}

type Stage = 'idle' | 'reading' | 'ocr'

// PDFs rarely store Khmer letters correctly: read Khmer from the page instead
const KHMER = /[\u1780-\u17FF\u19E0-\u19FF]/

const ACCEPT = ['application/pdf']

const config = useRuntimeConfig()

const file = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const result = ref<Result | null>(null)
const stage = ref<Stage>('idle')
const error = ref<string | null>(null)
const khmerFound = ref(false)
let controller: AbortController | null = null

const loading = computed(() => stage.value !== 'idle')
const hasText = computed(() => !!result.value?.text.trim())
const emptyPages = computed(() => result.value?.pages.filter(p => !p.text.trim()).length ?? 0)

function setPreview(next: File | null) {
  if (previewUrl.value)
    URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = next ? URL.createObjectURL(next) : null
}

async function readTextLayer(signal: AbortSignal): Promise<Result> {
  const res = await postFilesForJson<ConvertResponse>({
    baseUrl: config.public.apiConvertUrl,
    endpoint: '/pdf/extract-text',
    files: [['file', file.value!]],
    signal,
  })
  return { method: 'text', text: res.text, pages: res.pages, avgConfidence: null }
}

async function runOcr(signal: AbortSignal): Promise<Result> {
  const res = await postFilesForJson<OcrResponse>({
    baseUrl: config.public.apiOcrUrl,
    endpoint: '/pdf/extract-text',
    files: [['file', file.value!]],
    signal,
  })
  const lines = res.pages.flatMap(p => p.lines)
  const avgConfidence = lines.length
    ? Math.round((lines.reduce((sum, l) => sum + l.confidence, 0) / lines.length) * 100)
    : null
  return {
    method: 'ocr',
    text: res.text,
    pages: res.pages.map(({ page, text }) => ({ page, text })),
    avgConfidence,
  }
}

// Try the PDF's own text first; fall back to OCR when there is none (scanned PDF).
async function extract(forceOcr = false) {
  if (!file.value)
    return
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller

  error.value = null
  result.value = null
  khmerFound.value = false

  try {
    if (!forceOcr) {
      stage.value = 'reading'
      const textResult = await readTextLayer(signal)
      khmerFound.value = KHMER.test(textResult.text)
      if (textResult.text.trim() && !khmerFound.value) {
        result.value = textResult
        return
      }
    }
    stage.value = 'ocr'
    result.value = await runOcr(signal)
  }
  catch (err: any) {
    if (isAbortError(err))
      return
    error.value = await blobApiErrorMessage(err)
  }
  finally {
    if (!signal.aborted)
      stage.value = 'idle'
  }
}

function onSelect(selected: File) {
  file.value = selected
  setPreview(selected)
  extract()
}

function reset() {
  controller?.abort()
  file.value = null
  setPreview(null)
  result.value = null
  error.value = null
  stage.value = 'idle'
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileSearch class="size-7" />
        {{ t('Extract Text from PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Upload a PDF to get its text. Scanned PDFs, and Khmer text, which PDFs rarely store correctly, are read with OCR automatically (English, Chinese and Khmer, up to 10 pages).') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <FileDropzone
      v-if="!file"
      :accept="ACCEPT"
      :max-size="MAX_UPLOAD_SIZE"
      :hint="t('PDF · up to 50 MB')"
      @select="onSelect"
      @error="message => (error = message)"
    />

    <div v-else class="grid gap-6 lg:grid-cols-2">
      <!-- Uploaded PDF -->
      <Card>
        <CardHeader>
          <CardTitle class="truncate">{{ file.name }}</CardTitle>
          <CardDescription>{{ (file.size / 1024).toFixed(0) }} KB</CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" :disabled="loading" @click="reset">
              <RotateCcw />
              {{ t('New PDF') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <object
            v-if="previewUrl"
            :data="previewUrl"
            type="application/pdf"
            class="bg-muted h-[28rem] w-full rounded-md border"
          >
            <div class="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
              {{ t('Preview isn\'t available in this browser.') }}
            </div>
          </object>
        </CardContent>
      </Card>

      <!-- Extracted text -->
      <Card>
        <CardHeader>
          <CardTitle class="flex items-center gap-2">
            {{ t('Extracted text') }}
            <Badge v-if="result && hasText" variant="secondary">
              {{ result.method === 'ocr' ? 'OCR' : t('Text layer') }}
            </Badge>
          </CardTitle>
          <CardDescription>
            <template v-if="stage === 'reading'">{{ t('Reading your PDF…') }}</template>
            <template v-else-if="stage === 'ocr'">{{ khmerFound ? t('Khmer text found. Reading it from the page…') : t('No selectable text found. Running OCR…') }}</template>
            <template v-else-if="result && hasText">
              {{ result.pages.length }} {{ result.pages.length === 1 ? t('page') : t('pages') }}
              <template v-if="result.avgConfidence !== null"> {{ t('· {avgConfidence}% avg. confidence', { avgConfidence: result.avgConfidence }) }}</template>
            </template>
            <template v-else-if="result">{{ t('No text found') }}</template>
            <template v-else-if="error">{{ t('Extraction failed') }}</template>
          </CardDescription>
          <CardAction class="flex gap-2">
            <Button v-if="error && !loading" variant="outline" size="sm" @click="extract()">
              {{ t('Retry') }}
            </Button>
            <CopyButton :text="result?.text ?? ''" />
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <div v-if="loading" class="text-muted-foreground flex h-48 flex-col items-center justify-center gap-2 text-center text-sm">
            <span class="flex items-center gap-2">
              <LoaderCircle class="size-4 animate-spin" />
              {{ stage === 'ocr' ? t('Scanning pages…') : t('Extracting text…') }}
            </span>
            <span v-if="stage === 'ocr'" class="text-xs">{{ t('This takes a few seconds per page, and longer for a full page of Khmer.') }}</span>
          </div>

          <template v-else-if="result && hasText">
            <!-- Mixed PDFs: some pages are scans with no text layer -->
            <div
              v-if="result.method === 'text' && emptyPages > 0"
              class="bg-muted/50 flex items-center justify-between gap-3 rounded-md border p-3 text-sm"
            >
              <span>
                {{ emptyPages === 1 ? t('1 page has no selectable text and may be scanned.') : t('{count} pages have no selectable text and may be scanned.', { count: emptyPages }) }}
              </span>
              <Button variant="outline" size="sm" @click="extract(true)">
                <ScanText />
                {{ t('Use OCR') }}
              </Button>
            </div>

            <div class="bg-muted/50 max-h-[28rem] space-y-4 overflow-auto rounded-md border p-4">
              <section v-for="page in result.pages" :key="page.page" class="space-y-1">
                <h3 v-if="result.pages.length > 1" class="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                  {{ t('Page {page}', { page: page.page }) }}
                </h3>
                <pre v-if="page.text.trim()" class="font-sans text-sm leading-relaxed whitespace-pre-wrap">{{ page.text }}</pre>
                <p v-else class="text-muted-foreground text-sm italic">{{ t('No text on this page.') }}</p>
              </section>
            </div>

            <p v-if="result.method === 'text'" class="text-muted-foreground text-xs">
              {{ t('Text looks wrong or garbled?') }}
              <button class="hover:text-foreground underline underline-offset-2" @click="extract(true)">{{ t('Read it with OCR instead') }}</button>
            </p>
          </template>

          <div v-else-if="result" class="text-muted-foreground flex h-48 items-center justify-center text-center text-sm">
            {{ t('We couldn\'t find any text in this PDF.') }}<br>{{ t('Try a sharper or higher-resolution scan.') }}
          </div>
          <div v-else class="text-muted-foreground flex h-48 items-center justify-center text-sm">
            {{ t('Nothing to show yet.') }}
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
