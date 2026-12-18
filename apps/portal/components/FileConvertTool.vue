<script setup lang="ts">
import { Download, FileText, LoaderCircle, RotateCcw } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { MAX_UPLOAD_SIZE, blobApiErrorMessage, isAbortError, postFiles } from '@/lib/api'
import { t } from '@/lib/i18n'

// Shared UI for tools that upload one file and get one file back,
// e.g. a PDF in, an Excel workbook out. Options go in the default slot, and
// their values in `fields`.

const props = withDefaults(defineProps<{
  baseUrl: string
  endpoint: string // POST, multipart: `file`; returns the converted file
  accept: string[]
  hint: string // shown in the drop zone, e.g. "PDF · up to 4 MB"
  maxSize?: number // files over 4 MB go through S3 (lib/api.ts)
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
  maxSize: MAX_UPLOAD_SIZE,
  fields: () => ({}),
  canConvert: true,
  fileNameSuffix: '',
  newFileLabel: () => t('New file'),
  busyLabel: () => t('Converting…'),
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
  return percent > 0 ? t('{percent}% smaller', { percent }) : null
})

const fileName = computed(() =>
  `${file.value ? file.value.name.replace(/\.[^.]+$/, '') : 'result'}${props.fileNameSuffix}.${props.resultExtension}`,
)

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${Number((bytes / 1024 / 1024).toFixed(1))} MB` : `${Math.ceil(bytes / 1024)} KB`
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

  try {
    const blob = await postFiles({
      baseUrl: props.baseUrl,
      endpoint: props.endpoint,
      files: [['file', file.value]],
      fields: props.fields,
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
            {{ t('This file is already well compressed, so it couldn\'t be made smaller. Try a stronger level, or download it as it is.') }}
          </p>
          <Button as-child class="w-full">
            <a :href="result.url" :download="fileName">
              <Download />
              {{ t('Download {resultLabel}', { resultLabel }) }}
            </a>
          </Button>
        </template>
      </CardContent>
    </Card>
  </div>
</template>
