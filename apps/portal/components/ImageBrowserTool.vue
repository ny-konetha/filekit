<script setup lang="ts">
import { CircleAlert, Download, FileArchive, ImageIcon, LoaderCircle, RotateCcw, ShieldCheck, Trash2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatSize, IMAGE_ACCEPT, IMAGE_FORMATS_HINT, isHeic, type ProcessedImage } from '@/lib/imageProcess'
import { downloadZip } from '@/lib/zip'

// Shared UI for image tools that run in the browser (compress, resize,
// convert): pick images, set the options (default slot), process them one by
// one, download each result or all of them as a ZIP. Nothing is uploaded.

const props = withDefaults(defineProps<{
  /** Makes one result; a new function (new settings) makes old results stale */
  process: (file: File) => Promise<ProcessedImage>
  canProcess?: boolean
  actionLabel: string
  zipName: string // e.g. "compressed-images.zip"
  maxFiles?: number
  maxFileSize?: number
}>(), {
  canProcess: true,
  maxFiles: 50,
  maxFileSize: 50 * 1024 * 1024,
})

interface Item {
  id: number
  file: File
  preview: string | null // HEIC can't be shown by most browsers
  status: 'waiting' | 'working' | 'done' | 'error'
  result?: ProcessedImage & { url: string }
  error?: string
}

const items = ref<Item[]>([])
const running = ref(false)
const zipping = ref(false)
const error = ref<string | null>(null)
let nextId = 0
let runId = 0

const done = computed(() => items.value.filter(item => item.status === 'done'))
const progress = computed(() => items.value.filter(item => item.status === 'done' || item.status === 'error').length)
const savedBytes = computed(() => {
  const before = done.value.reduce((sum, item) => sum + item.file.size, 0)
  const after = done.value.reduce((sum, item) => sum + item.result!.blob.size, 0)
  return { before, after }
})

function change(item: Item) {
  const { before, after } = { before: item.file.size, after: item.result!.blob.size }
  const percent = Math.round((1 - after / before) * 100)
  if (item.result!.unchanged)
    return 'Already optimised'
  if (percent > 0)
    return `${percent}% smaller`
  if (percent < 0)
    return `${-percent}% larger`
  return 'Same size'
}

function clearResult(item: Item) {
  if (item.result)
    URL.revokeObjectURL(item.result.url)
  item.result = undefined
  item.error = undefined
  item.status = 'waiting'
}

function addFiles(files: File[]) {
  const room = props.maxFiles - items.value.length
  if (files.length > room)
    error.value = `You can add up to ${props.maxFiles} images; ${files.length - room} ${files.length - room === 1 ? 'was' : 'were'} skipped.`
  for (const file of files.slice(0, Math.max(room, 0))) {
    const preview = isHeic(file) ? null : URL.createObjectURL(file)
    items.value.push({ id: nextId++, file, preview, status: 'waiting' })
  }
}

function remove(index: number) {
  const [item] = items.value.splice(index, 1)
  if (item) {
    clearResult(item)
    if (item.preview)
      URL.revokeObjectURL(item.preview)
  }
}

// New settings: the results no longer match them
watch(() => props.process, () => {
  runId++
  running.value = false
  items.value.forEach(clearResult)
})

async function run() {
  if (!props.canProcess || !items.value.length)
    return
  const id = ++runId
  running.value = true
  error.value = null
  items.value.forEach(clearResult)
  for (const item of items.value) {
    if (id !== runId)
      return // settings changed or reset: a newer run (or none) takes over
    item.status = 'working'
    try {
      const result = await props.process(item.file)
      if (id !== runId)
        return
      item.result = { ...result, url: URL.createObjectURL(result.blob) }
      item.status = 'done'
    }
    catch (err: any) {
      if (id !== runId)
        return
      item.error = err?.message || 'This image could not be processed.'
      item.status = 'error'
    }
  }
  running.value = false
}

async function downloadAll() {
  zipping.value = true
  try {
    await downloadZip(done.value.map(item => ({ name: item.result!.name, blob: item.result!.blob })), props.zipName)
  }
  catch {
    error.value = 'Could not create the ZIP file. Download the images one by one instead.'
  }
  finally {
    zipping.value = false
  }
}

function reset() {
  runId++
  running.value = false
  while (items.value.length)
    remove(0)
  error.value = null
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="space-y-6">
    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!items.length">
      <FileDropzone
        multiple
        :accept="IMAGE_ACCEPT"
        :max-size="maxFileSize"
        :hint="`${IMAGE_FORMATS_HINT} · up to ${maxFiles} images, ${formatSize(maxFileSize)} each`"
        @select-many="addFiles"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
        <ShieldCheck class="size-4" />
        Your images are processed on your device and never uploaded.
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <Card>
        <CardHeader>
          <CardTitle>Images</CardTitle>
          <CardDescription>
            {{ items.length }} {{ items.length === 1 ? 'image' : 'images' }}
            <template v-if="done.length && !running">
              · {{ formatSize(savedBytes.before) }} → {{ formatSize(savedBytes.after) }}
            </template>
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset">
              <RotateCcw />
              Start over
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-4">
          <ul class="divide-y rounded-lg border">
            <li v-for="(item, index) in items" :key="item.id" class="flex items-center gap-3 p-2">
              <div class="bg-muted flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md">
                <img v-if="item.preview" :src="item.preview" :alt="item.file.name" class="size-full object-cover">
                <ImageIcon v-else class="text-muted-foreground size-5" />
              </div>
              <div class="min-w-0 flex-1 space-y-0.5">
                <p class="truncate text-sm font-medium" :title="item.file.name">{{ item.result?.name ?? item.file.name }}</p>
                <p class="text-muted-foreground text-xs tabular-nums">
                  <template v-if="item.status === 'done' && item.result">
                    {{ formatSize(item.file.size) }} → {{ formatSize(item.result.blob.size) }}
                    · {{ item.result.width }} × {{ item.result.height }}
                    · <span class="text-foreground font-medium">{{ change(item) }}</span>
                  </template>
                  <span v-else-if="item.status === 'error'" class="text-destructive flex items-center gap-1">
                    <CircleAlert class="size-3 shrink-0" />{{ item.error }}
                  </span>
                  <template v-else-if="item.status === 'working'">Processing…</template>
                  <template v-else>{{ formatSize(item.file.size) }}</template>
                </p>
              </div>
              <LoaderCircle v-if="item.status === 'working'" class="text-muted-foreground size-4 animate-spin" />
              <Button v-if="item.status === 'done' && item.result" as-child variant="outline" size="sm">
                <a :href="item.result.url" :download="item.result.name" :aria-label="`Download ${item.result.name}`">
                  <Download />
                  <span class="hidden sm:inline">Download</span>
                </a>
              </Button>
              <Button
                variant="ghost" size="icon-xs" :disabled="running"
                :aria-label="`Remove ${item.file.name}`" @click="remove(index)"
              >
                <Trash2 />
              </Button>
            </li>
          </ul>

          <FileDropzone
            v-if="items.length < maxFiles"
            multiple
            compact
            :disabled="running"
            :accept="IMAGE_ACCEPT"
            :max-size="maxFileSize"
            hint="Add more images"
            @select-many="addFiles"
            @error="message => (error = message)"
          />
        </CardContent>
      </Card>

      <div class="space-y-6">
        <Card>
          <CardContent class="space-y-5">
            <slot :disabled="running" />
            <Button class="w-full" :disabled="running || !canProcess" @click="run">
              <LoaderCircle v-if="running" class="animate-spin" />
              {{ running ? `Processing ${progress + 1} of ${items.length}…` : actionLabel }}
            </Button>
            <Button v-if="done.length > 1 && !running" variant="outline" class="w-full" :disabled="zipping" @click="downloadAll">
              <LoaderCircle v-if="zipping" class="animate-spin" />
              <FileArchive v-else />
              Download all (ZIP)
            </Button>
            <p class="text-muted-foreground flex items-center gap-1.5 text-xs">
              <ShieldCheck class="size-3.5 shrink-0" />
              Processed on your device. Nothing is uploaded.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>
</template>
