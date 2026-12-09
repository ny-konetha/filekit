<script setup lang="ts">
import { Download, FileText, LoaderCircle, RotateCcw } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { blobApiErrorMessage, isAbortError } from '@/lib/api'

// Shared UI for tools that upload one file and get one file back,
// e.g. a PDF in, an Excel workbook out. Options go in the default slot, and
// their values in `fields`.

const props = withDefaults(defineProps<{
  baseUrl: string
  endpoint: string // POST, multipart: `file`; returns the converted file
  accept: string[]
  hint: string // shown in the drop zone, e.g. "PDF · up to 4 MB"
  maxSize?: number // Lambda caps payloads at ~6 MB after base64 encoding
  fields?: Record<string, string> // extra form fields, e.g. { mode: 'each' }
  canConvert?: boolean // false while the options are incomplete
  resultExtension: string // e.g. "xlsx"
  resultLabel: string // e.g. "Excel" → "Download Excel"
  actionLabel: string // e.g. "Convert to Excel"
  fileNameSuffix?: string // e.g. "-pages" → "report-pages.zip"
  showSaving?: boolean // compare the result's size with the original's (compress tools)
  newFileLabel?: string
  busyLabel?: string
  busyHint?: string
}>(), {
  maxSize: 4 * 1024 * 1024,
  fields: () => ({}),
  canConvert: true,
  fileNameSuffix: '',
  newFileLabel: 'New file',
  busyLabel: 'Converting…',
})

const file = ref<File | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
let controller: AbortController | null = null

const saving = computed(() => {
  if (!file.value || !result.value)
    return null
  const percent = Math.round((1 - result.value.size / file.value.size) * 100)
  return percent > 0 ? `${percent}% smaller` : null
})

const fileName = computed(() =>
  `${file.value ? file.value.name.replace(/\.[^.]+$/, '') : 'result'}${props.fileNameSuffix}.${props.resultExtension}`,
)

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`
}

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

function onSelect(selected: File) {
  error.value = null
  clearResult()
  file.value = selected
}

// Changing an option makes an existing result stale
watch(() => props.fields, clearResult, { deep: true })

async function convert() {
  if (!file.value || !props.canConvert)
    return
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  error.value = null
  clearResult()

  const body = new FormData()
  body.append('file', file.value)
  for (const [name, value] of Object.entries(props.fields))
    body.append(name, value)
  try {
    const blob = await $fetch<Blob>(props.endpoint, {
      baseURL: props.baseUrl,
      method: 'POST',
      body,
      responseType: 'blob',
      signal: controller.signal,
    })
    result.value = { url: URL.createObjectURL(blob), size: blob.size }
  }
  catch (err: any) {
    if (isAbortError(err))
      return
    error.value = await blobApiErrorMessage(err)
  }
  finally {
    loading.value = false
  }
}

function reset() {
  controller?.abort()
  file.value = null
  clearResult()
  error.value = null
  loading.value = false
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="space-y-6">
    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <FileDropzone
      v-if="!file"
      :accept="accept"
      :max-size="maxSize"
      :hint="hint"
      @select="onSelect"
      @error="message => (error = message)"
    />

    <Card v-else class="mx-auto max-w-xl">
      <CardHeader>
        <CardTitle class="flex min-w-0 items-center gap-2">
          <FileText class="size-4 shrink-0" />
          <span class="truncate">{{ file.name }}</span>
        </CardTitle>
        <CardDescription>{{ formatSize(file.size) }}</CardDescription>
        <CardAction>
          <Button variant="ghost" size="sm" :disabled="loading" @click="reset">
            <RotateCcw />
            {{ newFileLabel }}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent class="space-y-3">
        <slot :disabled="loading" />
        <Button v-if="!result" class="w-full" :disabled="loading || !canConvert" @click="convert">
          <LoaderCircle v-if="loading" class="animate-spin" />
          {{ loading ? busyLabel : actionLabel }}
        </Button>
        <p v-if="loading && busyHint" class="text-muted-foreground text-center text-xs">{{ busyHint }}</p>

        <template v-if="result">
          <p class="text-muted-foreground text-sm">
            <span class="text-foreground font-medium">{{ fileName }}</span> ·
            <template v-if="showSaving">{{ formatSize(file.size) }} → </template>{{ formatSize(result.size) }}
            <span v-if="showSaving && saving" class="text-foreground font-medium"> · {{ saving }}</span>
          </p>
          <p v-if="showSaving && !saving" class="text-muted-foreground text-sm">
            This file is already well compressed, so it couldn't be made smaller. Try a stronger level, or download it as it is.
          </p>
          <Button as-child class="w-full">
            <a :href="result.url" :download="fileName">
              <Download />
              Download {{ resultLabel }}
            </a>
          </Button>
        </template>
      </CardContent>
    </Card>
  </div>
</template>
