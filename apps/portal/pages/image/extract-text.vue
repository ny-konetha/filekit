<script setup lang="ts">
import { LoaderCircle, RotateCcw, ScanText } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { apiErrorMessage, isAbortError } from '@/lib/api'

useToolSeo('/image/extract-text')

interface OcrLine {
  text: string
  confidence: number
  bbox: number[][]
}

interface OcrResponse {
  line_count: number
  has_text: boolean
  text: string
  lines: OcrLine[]
}

const ACCEPT = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']
// Lambda caps request payloads at ~6 MB after base64 encoding
const MAX_SIZE = 4 * 1024 * 1024

const config = useRuntimeConfig()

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
  controller = new AbortController()

  loading.value = true
  error.value = null
  result.value = null

  const body = new FormData()
  body.append('file', file.value)

  try {
    result.value = await $fetch<OcrResponse>('/image/extract-text', {
      baseURL: config.public.apiOcrUrl,
      method: 'POST',
      body,
      signal: controller.signal,
    })
  }
  catch (err: any) {
    if (isAbortError(err))
      return
    error.value = apiErrorMessage(err)
  }
  finally {
    loading.value = false
  }
}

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
      <p class="text-muted-foreground text-sm">Image</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <ScanText class="size-7" />
        Extract Text from an Image
      </h1>
      <p class="text-muted-foreground">
        Upload a photo, screenshot or scan to pull out its text. English and Chinese are supported.
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <FileDropzone
      v-if="!file"
      :accept="ACCEPT"
      :max-size="MAX_SIZE"
      hint="PNG, JPEG, WebP, BMP or TIFF · up to 4 MB"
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
              New image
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
          <CardTitle>Extracted text</CardTitle>
          <CardDescription>
            <template v-if="loading">Reading your image…</template>
            <template v-else-if="result?.has_text">
              {{ result.line_count }} {{ result.line_count === 1 ? 'line' : 'lines' }}
              <template v-if="avgConfidence !== null"> · {{ avgConfidence }}% avg. confidence</template>
            </template>
            <template v-else-if="result">No text found</template>
            <template v-else-if="error">Extraction failed</template>
          </CardDescription>
          <CardAction class="flex gap-2">
            <Button v-if="error && !loading" variant="outline" size="sm" @click="extract">
              Retry
            </Button>
            <CopyButton :text="result?.text ?? ''" />
          </CardAction>
        </CardHeader>
        <CardContent>
          <div v-if="loading" class="text-muted-foreground flex h-48 items-center justify-center gap-2 text-sm">
            <LoaderCircle class="size-4 animate-spin" />
            Extracting text…
          </div>
          <pre
            v-else-if="result?.has_text"
            class="bg-muted/50 max-h-[28rem] overflow-auto rounded-md border p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap"
          >{{ result.text }}</pre>
          <div v-else-if="result" class="text-muted-foreground flex h-48 items-center justify-center text-center text-sm">
            We couldn't find any text in this image.<br>Try a sharper or higher-contrast image.
          </div>
          <div v-else class="text-muted-foreground flex h-48 items-center justify-center text-sm">
            Nothing to show yet.
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
