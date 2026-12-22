<script setup lang="ts">
import { ArrowLeft, ArrowRight, Download, FileText, LoaderCircle, RotateCcw, Trash2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { MAX_UPLOAD_SIZE, blobApiErrorMessage, isAbortError, postFiles } from '@/lib/api'
import { t } from '@/lib/i18n'
import { pdfFromEach } from '@/lib/pagePdfs'

// Shared UI for tools that upload several files and get one file back (images
// to a PDF or an Excel workbook, PDFs merged into one, ...): pick, reorder and
// remove files, choose options, create and download.

const props = withDefaults(defineProps<{
  baseUrl: string
  endpoint: string // POST, multipart: `files` (repeated) + one field per option group; returns the file
  optionGroups?: OptionGroup[]
  onePerRequest?: boolean // send each file on its own and join the PDFs here (slow tools)
  maxFiles: number
  minFiles?: number
  itemName?: 'image' | 'PDF' // "3 images", "Add more images"
  accept?: string[]
  hint?: string // under the drop zone; by default the formats, file count and size
  maxTotalSize?: number // files over 4 MB in total go through S3 (lib/api.ts)
  fileNameSuffix?: string // e.g. "-text" → "scan-text.pdf"
  defaultFileName?: string // used for more than one file
  resultExtension?: string // of the returned file, e.g. "xlsx"
  resultLabel?: string // e.g. "Excel" → "Download Excel"
  actionLabel?: string
  preview?: boolean // show the result in the page (PDFs only)
  busyLabel?: string
  busyHint?: string
}>(), {
  optionGroups: () => [],
  minFiles: 1,
  itemName: 'image',
  accept: () => ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff', 'image/gif'],
  maxTotalSize: MAX_UPLOAD_SIZE,
  fileNameSuffix: '',
  defaultFileName: 'images.pdf',
  resultExtension: 'pdf',
  resultLabel: 'PDF',
  actionLabel: () => t('Create PDF'),
  preview: true,
  busyLabel: () => t('Creating PDF…'),
})

interface PickedFile {
  id: number
  file: File
  url: string | null // preview, for images only
}

const picked = ref<PickedFile[]>([])
const choices = ref<Record<string, string>>(
  Object.fromEntries(props.optionGroups.map(group => [group.name, group.options[0]!.value])),
)
const loading = ref(false)
const error = ref<string | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
let nextId = 0
let controller: AbortController | null = null

const totalSize = computed(() => picked.value.reduce((sum, img) => sum + img.file.size, 0))
const overLimit = computed(() => totalSize.value > props.maxTotalSize)
const fileName = computed(() => {
  const first = picked.value[0]?.file.name
  return picked.value.length === 1 && first
    ? `${first.replace(/\.[^.]+$/, '')}${props.fileNameSuffix}.${props.resultExtension}`
    : props.defaultFileName
})
const plural = computed(() => props.itemName === 'image' ? t('images') : t('PDFs'))
const title = computed(() => plural.value[0]!.toUpperCase() + plural.value.slice(1))
const tooFew = computed(() => picked.value.length < props.minFiles)
const formatHint = computed(() => {
  if (props.hint)
    return props.hint
  const names = props.accept.map(type => type.split('/').pop()!.toUpperCase())
  const formats = names.length > 1 ? t('{formats} or {last}', { formats: names.slice(0, -1).join(', '), last: names.at(-1) }) : names[0]
  return t('{formats} · up to {maxFiles} {plural}, {size} in total', { formats, maxFiles: props.maxFiles, plural: plural.value, size: formatSize(props.maxTotalSize) })
})

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${Number((bytes / 1024 / 1024).toFixed(1))} MB` : `${Math.ceil(bytes / 1024)} KB`
}

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

function addFiles(files: File[]) {
  const room = props.maxFiles - picked.value.length
  if (files.length > room)
    error.value = t('You can add up to {maxFiles} {plural}; {count} skipped.', { maxFiles: props.maxFiles, plural: plural.value, count: files.length - room })
  for (const file of files.slice(0, Math.max(room, 0))) {
    const url = file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    picked.value.push({ id: nextId++, file, url })
  }
}

function removeFile(index: number) {
  const [removed] = picked.value.splice(index, 1)
  if (removed?.url)
    URL.revokeObjectURL(removed.url)
}

function moveFile(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= picked.value.length)
    return
  const list = picked.value
  ;[list[index], list[target]] = [list[target]!, list[index]!]
}

// Any change to the inputs makes an existing result stale
watch([picked, choices], clearResult, { deep: true })

async function create() {
  if (tooFew.value || overLimit.value)
    return
  controller?.abort()
  const { signal } = controller = new AbortController()

  loading.value = true
  error.value = null
  clearResult()

  try {
    const files = picked.value.map(img => img.file)
    const fields = { ...choices.value }
    const send = (sent: File[]) => postFiles({
      baseUrl: props.baseUrl,
      endpoint: props.endpoint,
      files: sent.map((file): [string, File] => ['files', file]),
      fields,
      signal,
    })
    const blob = props.onePerRequest ? await pdfFromEach(files, file => send([file])) : await send(files)
    if (signal.aborted)
      return
    result.value = { url: URL.createObjectURL(blob), size: blob.size }
  }
  catch (err: any) {
    if (signal.aborted || isAbortError(err))
      return
    // Other pages may still be on their way
    controller?.abort()
    error.value = await blobApiErrorMessage(err)
  }
  finally {
    loading.value = false
  }
}

function reset() {
  controller?.abort()
  for (const img of picked.value) {
    if (img.url)
      URL.revokeObjectURL(img.url)
  }
  picked.value = []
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
      v-if="!picked.length"
      multiple
      :accept="accept"
      :max-size="maxTotalSize"
      :hint="formatHint"
      @select-many="addFiles"
      @error="message => (error = message)"
    />

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <!-- Files, in order -->
      <Card>
        <CardHeader>
          <CardTitle>{{ title }}</CardTitle>
          <CardDescription :class="overLimit && 'text-destructive'">
            {{ picked.length }} {{ picked.length === 1 ? (itemName === 'image' ? t('image') : itemName) : plural }} · {{ formatSize(totalSize) }}
            <template v-if="overLimit"> {{ t('· over the {size} limit, remove some {plural}', { size: formatSize(maxTotalSize), plural }) }}</template>
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" :disabled="loading" @click="reset">
              <RotateCcw />
              {{ t('Start over') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-4">
          <ol class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <li v-for="(img, index) in picked" :key="img.id" class="bg-card relative overflow-hidden rounded-lg border">
              <div class="bg-muted aspect-[3/4]">
                <img v-if="img.url" :src="img.url" :alt="img.file.name" class="size-full object-contain">
                <div v-else class="text-muted-foreground flex size-full flex-col items-center justify-center gap-2">
                  <FileText class="size-10" />
                  <span class="text-xs font-medium">{{ formatSize(img.file.size) }}</span>
                </div>
              </div>
              <span class="bg-background/90 absolute top-2 left-2 rounded-md border px-1.5 text-xs font-medium tabular-nums">
                {{ index + 1 }}
              </span>
              <div class="flex items-center gap-1 border-t p-1.5">
                <span class="text-muted-foreground min-w-0 flex-1 truncate px-1 text-xs" :title="img.file.name">
                  {{ img.file.name }}
                </span>
                <Button
                  variant="ghost" size="icon-xs" :disabled="loading || index === 0"
                  :aria-label="t('Move {name} earlier', { name: img.file.name })" @click="moveFile(index, -1)"
                >
                  <ArrowLeft />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="loading || index === picked.length - 1"
                  :aria-label="t('Move {name} later', { name: img.file.name })" @click="moveFile(index, 1)"
                >
                  <ArrowRight />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="loading"
                  :aria-label="t('Remove {name}', { name: img.file.name })" @click="removeFile(index)"
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          </ol>

          <FileDropzone
            v-if="picked.length < maxFiles"
            multiple
            compact
            :disabled="loading"
            :accept="accept"
            :max-size="maxTotalSize"
            :hint="t('Add more {plural}', { plural })"
            @select-many="addFiles"
            @error="message => (error = message)"
          />
        </CardContent>
      </Card>

      <!-- Options and result -->
      <div class="space-y-6">
        <Card>
          <CardContent class="space-y-5">
            <OptionPicker
              v-for="group in optionGroups"
              :key="group.name"
              v-model="choices[group.name]!"
              :group="group"
              :disabled="loading"
            />

            <Button class="w-full" :disabled="loading || overLimit || tooFew" @click="create">
              <LoaderCircle v-if="loading" class="animate-spin" />
              {{ loading ? busyLabel : actionLabel }}
            </Button>
            <p v-if="loading && busyHint" class="text-muted-foreground text-center text-xs">{{ busyHint }}</p>
            <p v-else-if="tooFew" class="text-muted-foreground text-center text-xs">
              {{ t('Add at least {minFiles} {plural}.', { minFiles, plural }) }}
            </p>
          </CardContent>
        </Card>

        <Card v-if="result">
          <CardHeader>
            <CardTitle class="truncate">{{ fileName }}</CardTitle>
            <CardDescription>{{ formatSize(result.size) }}</CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            <object v-if="preview" :data="result.url" type="application/pdf" class="bg-muted h-64 w-full rounded-md border">
              <div class="text-muted-foreground flex h-full items-center justify-center p-4 text-center text-sm">
                {{ t('Preview isn\'t available in this browser.') }}
              </div>
            </object>
            <Button as-child class="w-full">
              <a :href="result.url" :download="fileName">
                <Download />
                {{ t('Download {resultLabel}', { resultLabel }) }}
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>
</template>
