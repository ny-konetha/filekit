<script setup lang="ts">
import { LoaderCircle, RotateCcw, ScanText } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { MAX_UPLOAD_SIZE, blobApiErrorMessage, isAbortError, postFilesForJson } from '@/lib/api'
import { t } from '@/lib/i18n'

useToolSeo('/image/extract-text')

interface OcrLine {
  text: string
  confidence: number
  bbox: number[][]
}

interface OcrResponse {
  language: string // the one it was read in
  line_count: number
  has_text: boolean
  text: string
  lines: OcrLine[]
}

const ACCEPT = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']

const LANGUAGES = [
  { value: 'auto', label: t('Automatic') },
  { value: 'en-zh', label: t('English or Chinese') },
  { value: 'km', label: t('Khmer') },
]

const config = useRuntimeConfig()

const language = ref('auto')
const file = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const result = ref<OcrResponse | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
let controller: AbortController | null = null

const avgConfidence = computed(() => {
  const lines = result.value?.lines ?? []
  if (!lines.length)
    return null
  return Math.round((lines.reduce((sum, l) => sum + l.confidence, 0) / lines.length) * 100)
})

function setPreview(next: File | null) {
  if (previewUrl.value)
    URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = next ? URL.createObjectURL(next) : null
}

function onSelect(selected: File) {
  file.value = selected
  setPreview(selected)
  extract()
}

function onError(message: string) {
  error.value = message
}

async function extract() {
  if (!file.value)
    return
  controller?.abort()
  const current = controller = new AbortController()

  loading.value = true
  error.value = null
  result.value = null

  try {
    const response = await postFilesForJson<OcrResponse>({
      baseUrl: config.public.apiOcrUrl,
      endpoint: '/image/extract-text',
      files: [['file', file.value]],
      fields: { language: language.value },
      signal: current.signal,
    })
    if (!current.signal.aborted)
      result.value = response
  }
  catch (err: any) {
    if (current.signal.aborted || isAbortError(err))
      return
    error.value = await blobApiErrorMessage(err)
  }
  finally {
    if (controller === current) // not when another one has started
      loading.value = false
  }
}

// The same image again, in the chosen language
watch(language, extract)

function reset() {
  controller?.abort()
  file.value = null
  setPreview(null)
  result.value = null
  error.value = null
  loading.value = false
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <ScanText class="size-7" />
        {{ t('Extract Text from an Image') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Upload a photo, screenshot or scan to pull out its text. English, Chinese and Khmer are supported.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h2 id="language-label" class="text-sm font-semibold">{{ t('Language of the text') }}</h2>
      <div role="radiogroup" aria-labelledby="language-label" class="flex flex-wrap gap-1.5">
        <button
          v-for="option in LANGUAGES"
          :key="option.value"
          type="button"
          role="radio"
          :aria-checked="language === option.value"
          class="rounded-md border px-3 py-1.5 text-sm transition-colors"
          :class="language === option.value ? 'border-primary bg-accent font-medium' : 'hover:bg-accent/50'"
          @click="language = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <FileDropzone
      v-if="!file"
      :accept="ACCEPT"
      :max-size="MAX_UPLOAD_SIZE"
      :hint="t('PNG, JPEG, WebP, BMP or TIFF · up to 50 MB')"
      @select="onSelect"
      @error="onError"
    />

    <div v-else class="grid gap-6 lg:grid-cols-2">
      <!-- Uploaded image -->
      <Card>
        <CardHeader>
          <CardTitle class="truncate">{{ file.name }}</CardTitle>
          <CardDescription>{{ (file.size / 1024).toFixed(0) }} KB</CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" :disabled="loading" @click="reset">
              <RotateCcw />
              {{ t('New image') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <img
            v-if="previewUrl"
            :src="previewUrl"
            :alt="file.name"
            class="bg-muted max-h-[28rem] w-full rounded-md border object-contain"
          >
        </CardContent>
      </Card>

      <!-- Extracted text -->
      <Card>
        <CardHeader>
          <CardTitle>{{ t('Extracted text') }}</CardTitle>
          <CardDescription>
            <template v-if="loading">{{ t('Reading your image…') }}</template>
            <template v-else-if="result?.has_text">
              {{ result.line_count }} {{ result.line_count === 1 ? t('line') : t('lines') }}
              <template v-if="avgConfidence !== null"> {{ t('· {avgConfidence}% avg. confidence', { avgConfidence }) }}</template>
              <template v-if="language === 'auto'"> · {{ result.language === 'km' ? t('Detected: Khmer') : t('Detected: English or Chinese') }}</template>
            </template>
            <template v-else-if="result">{{ t('No text found') }}</template>
            <template v-else-if="error">{{ t('Extraction failed') }}</template>
          </CardDescription>
          <CardAction class="flex gap-2">
            <Button v-if="error && !loading" variant="outline" size="sm" @click="extract">
              {{ t('Retry') }}
            </Button>
            <CopyButton :text="result?.text ?? ''" />
          </CardAction>
        </CardHeader>
        <CardContent>
          <div v-if="loading" class="text-muted-foreground flex h-48 items-center justify-center gap-2 text-sm">
            <LoaderCircle class="size-4 animate-spin" />
            {{ t('Extracting text…') }}
          </div>
          <pre
            v-else-if="result?.has_text"
            class="bg-muted/50 max-h-[28rem] overflow-auto rounded-md border p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap"
          >{{ result.text }}</pre>
          <div v-else-if="result" class="text-muted-foreground flex h-48 items-center justify-center text-center text-sm">
            {{ t('We couldn\'t find any text in this image.') }}<br>{{ t('Try a sharper or higher-contrast image.') }}
          </div>
          <div v-else class="text-muted-foreground flex h-48 items-center justify-center text-sm">
            {{ t('Nothing to show yet.') }}
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
