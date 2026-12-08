<script setup lang="ts">
import { ArrowLeft, ArrowRight, Download, LoaderCircle, RotateCcw, Trash2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { blobApiErrorMessage, isAbortError } from '@/lib/api'

// Shared UI for tools that upload several images and get one file back (a PDF,
// an Excel workbook, ...): pick, reorder and remove images, choose options,
// create and download.

export interface ToolOption {
  value: string
  label: string
  hint: string
}

// A set of choices sent as one form field, e.g. { name: 'page_size', ... }.
// The first option is the default.
export interface OptionGroup {
  name: string
  label: string
  options: ToolOption[]
}

const props = withDefaults(defineProps<{
  baseUrl: string
  endpoint: string // POST, multipart: `files` (repeated) + one field per option group; returns the file
  optionGroups?: OptionGroup[]
  maxImages: number
  accept?: string[]
  maxTotalSize?: number // Lambda caps payloads at ~6 MB after base64 encoding
  fileNameSuffix?: string // e.g. "-text" → "scan-text.pdf"
  defaultFileName?: string // used for more than one image
  resultExtension?: string // of the returned file, e.g. "xlsx"
  resultLabel?: string // e.g. "Excel" → "Download Excel"
  actionLabel?: string
  preview?: boolean // show the result in the page (PDFs only)
  busyLabel?: string
  busyHint?: string
}>(), {
  optionGroups: () => [],
  accept: () => ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff', 'image/gif'],
  maxTotalSize: 4 * 1024 * 1024,
  fileNameSuffix: '',
  defaultFileName: 'images.pdf',
  resultExtension: 'pdf',
  resultLabel: 'PDF',
  actionLabel: 'Create PDF',
  preview: true,
  busyLabel: 'Creating PDF…',
})

interface PickedImage {
  id: number
  file: File
  url: string
}

const images = ref<PickedImage[]>([])
const choices = ref<Record<string, string>>(
  Object.fromEntries(props.optionGroups.map(group => [group.name, group.options[0]!.value])),
)
const loading = ref(false)
const error = ref<string | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
let nextId = 0
let controller: AbortController | null = null

const totalSize = computed(() => images.value.reduce((sum, img) => sum + img.file.size, 0))
const overLimit = computed(() => totalSize.value > props.maxTotalSize)
const fileName = computed(() => {
  const first = images.value[0]?.file.name
  return images.value.length === 1 && first
    ? `${first.replace(/\.[^.]+$/, '')}${props.fileNameSuffix}.${props.resultExtension}`
    : props.defaultFileName
})
const formatHint = computed(() => {
  const names = props.accept.map(type => type.replace('image/', '').toUpperCase())
  return `${names.slice(0, -1).join(', ')} or ${names.at(-1)} · up to ${props.maxImages} images, ${formatSize(props.maxTotalSize)} in total`
})

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`
}

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

function addImages(files: File[]) {
  const room = props.maxImages - images.value.length
  if (files.length > room)
    error.value = `You can add up to ${props.maxImages} images; ${files.length - room} ${files.length - room === 1 ? 'was' : 'were'} skipped.`
  for (const file of files.slice(0, Math.max(room, 0)))
    images.value.push({ id: nextId++, file, url: URL.createObjectURL(file) })
}

function removeImage(index: number) {
  const [removed] = images.value.splice(index, 1)
  if (removed)
    URL.revokeObjectURL(removed.url)
}

function moveImage(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= images.value.length)
    return
  const list = images.value
  ;[list[index], list[target]] = [list[target]!, list[index]!]
}

// Any change to the inputs makes an existing result stale
watch([images, choices], clearResult, { deep: true })

async function create() {
  if (!images.value.length || overLimit.value)
    return
  controller?.abort()
  controller = new AbortController()

  loading.value = true
  error.value = null
  clearResult()

  const body = new FormData()
  for (const img of images.value)
    body.append('files', img.file)
  for (const [name, value] of Object.entries(choices.value))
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
  for (const img of images.value)
    URL.revokeObjectURL(img.url)
  images.value = []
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
      v-if="!images.length"
      multiple
      :accept="accept"
      :max-size="maxTotalSize"
      :hint="formatHint"
      @select-many="addImages"
      @error="message => (error = message)"
    />

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <!-- Images, in page order -->
      <Card>
        <CardHeader>
          <CardTitle>Images</CardTitle>
          <CardDescription :class="overLimit && 'text-destructive'">
            {{ images.length }} {{ images.length === 1 ? 'image' : 'images' }} · {{ formatSize(totalSize) }}
            <template v-if="overLimit"> · over the {{ formatSize(maxTotalSize) }} limit, remove some images</template>
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" :disabled="loading" @click="reset">
              <RotateCcw />
              Start over
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-4">
          <ol class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <li v-for="(img, index) in images" :key="img.id" class="bg-card relative overflow-hidden rounded-lg border">
              <div class="bg-muted aspect-[3/4]">
                <img :src="img.url" :alt="img.file.name" class="size-full object-contain">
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
                  :aria-label="`Move ${img.file.name} earlier`" @click="moveImage(index, -1)"
                >
                  <ArrowLeft />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="loading || index === images.length - 1"
                  :aria-label="`Move ${img.file.name} later`" @click="moveImage(index, 1)"
                >
                  <ArrowRight />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="loading"
                  :aria-label="`Remove ${img.file.name}`" @click="removeImage(index)"
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          </ol>

          <FileDropzone
            v-if="images.length < maxImages"
            multiple
            compact
            :disabled="loading"
            :accept="accept"
            :max-size="maxTotalSize"
            hint="Add more images"
            @select-many="addImages"
            @error="message => (error = message)"
          />
        </CardContent>
      </Card>

      <!-- Options and result -->
      <div class="space-y-6">
        <Card>
          <CardContent class="space-y-5">
            <div v-for="group in optionGroups" :key="group.name" class="space-y-2">
              <h3 :id="`option-${group.name}`" class="text-sm font-semibold">{{ group.label }}</h3>
              <div role="radiogroup" :aria-labelledby="`option-${group.name}`" class="space-y-2">
                <button
                  v-for="option in group.options"
                  :key="option.value"
                  type="button"
                  role="radio"
                  :aria-checked="choices[group.name] === option.value"
                  :disabled="loading"
                  class="w-full rounded-md border p-3 text-left text-sm transition-colors disabled:opacity-50"
                  :class="choices[group.name] === option.value ? 'border-primary bg-accent' : 'hover:bg-accent/50'"
                  @click="choices[group.name] = option.value"
                >
                  <div class="font-medium">{{ option.label }}</div>
                  <div class="text-muted-foreground text-xs">{{ option.hint }}</div>
                </button>
              </div>
            </div>

            <Button class="w-full" :disabled="loading || overLimit" @click="create">
              <LoaderCircle v-if="loading" class="animate-spin" />
              {{ loading ? busyLabel : actionLabel }}
            </Button>
            <p v-if="loading && busyHint" class="text-muted-foreground text-center text-xs">{{ busyHint }}</p>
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
                Preview isn't available in this browser.
              </div>
            </object>
            <Button as-child class="w-full">
              <a :href="result.url" :download="fileName">
                <Download />
                Download {{ resultLabel }}
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>
</template>
