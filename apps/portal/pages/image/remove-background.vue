<script setup lang="ts">
import { Download, Eraser, ImageIcon, LoaderCircle, RotateCcw, ShieldCheck } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { blobApiErrorMessage, isAbortError } from '@/lib/api'
import { t } from '@/lib/i18n'
import { decodeImage, formatSize, IMAGE_ACCEPT, IMAGE_FORMATS_HINT, ImageProcessError, outputName } from '@/lib/imageProcess'
import { cutOut, saveCutOut } from '@/lib/removeBackground'

useToolSeo('/image/remove-background')
const config = useRuntimeConfig()

const MAX_FILE_SIZE = 50 * 1024 * 1024

type Background = 'transparent' | 'white' | 'color'
const BACKGROUNDS: { label: string, value: Background }[] = [
  { label: t('Transparent'), value: 'transparent' },
  { label: t('White'), value: 'white' },
  { label: t('Colour'), value: 'color' },
]

const file = ref<File | null>(null)
const working = ref(false)
const cutout = shallowRef<HTMLCanvasElement | null>(null)
const background = ref<Background>('transparent')
const color = ref('#3b82f6')
const result = ref<{ url: string, name: string, size: number } | null>(null)
const originalUrl = ref<string | null>(null)
const showOriginal = ref(false)
const error = ref<string | null>(null)
let request: AbortController | null = null
let saves = 0

const fill = computed(() => ({ transparent: null, white: '#ffffff', color: color.value })[background.value])

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

async function onSelect(selected: File) {
  reset()
  file.value = selected
  working.value = true
  const controller = request = new AbortController()
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await decodeImage(selected)
    const canvas = await cutOut(bitmap, config.public.apiOcrUrl, controller.signal)
    if (controller.signal.aborted)
      return
    // Shown for comparing: drawn again, as browsers can't display HEIC files
    const preview = document.createElement('canvas')
    preview.width = canvas.width
    preview.height = canvas.height
    preview.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const { blob } = await saveCutOut(preview, '#ffffff')
    if (controller.signal.aborted)
      return
    originalUrl.value = URL.createObjectURL(blob)
    cutout.value = canvas
    await save()
  }
  catch (err: any) {
    if (controller.signal.aborted || isAbortError(err))
      return
    const message = err instanceof ImageProcessError ? err.message : await blobApiErrorMessage(err)
    reset()
    error.value = message
  }
  finally {
    bitmap?.close()
    if (request === controller)
      working.value = false
  }
}

/** Make the file to show and download, with the chosen background. */
async function save() {
  if (!cutout.value || !file.value)
    return
  const turn = ++saves
  try {
    const { blob, type } = await saveCutOut(cutout.value, fill.value)
    if (turn !== saves) // another colour was chosen meanwhile
      return
    clearResult()
    result.value = { url: URL.createObjectURL(blob), name: outputName(file.value, type, '-no-background'), size: blob.size }
  }
  catch (err: any) {
    if (turn === saves)
      error.value = err instanceof ImageProcessError ? err.message : t('Could not save this image.')
  }
}
watch(fill, save)

function reset() {
  request?.abort()
  request = null
  saves++
  clearResult()
  if (originalUrl.value)
    URL.revokeObjectURL(originalUrl.value)
  originalUrl.value = null
  showOriginal.value = false
  cutout.value = null
  file.value = null
  working.value = false
  error.value = null
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Eraser class="size-7" />
        {{ t('Remove Background') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Cut people, animals and products out of a photo automatically. Download the result with a transparent background, or put it on white or any colour.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!cutout">
      <div v-if="working" class="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-sm" role="status">
        <p class="text-muted-foreground flex items-center gap-2">
          <LoaderCircle class="size-4 animate-spin" />
          {{ t('Removing the background…') }}
        </p>
        <Button variant="outline" size="sm" @click="reset">{{ t('Cancel') }}</Button>
      </div>
      <FileDropzone
        v-else
        :accept="IMAGE_ACCEPT"
        :max-size="MAX_FILE_SIZE"
        :hint="t('{formats} · up to {size}', { formats: t(IMAGE_FORMATS_HINT), size: formatSize(MAX_FILE_SIZE) })"
        @select="onSelect"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-center text-sm">
        <ShieldCheck class="size-4 shrink-0" />
        {{ t('A reduced copy of your photo is sent to our server, and deleted as soon as the subject is found.') }}
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <Card class="min-w-0">
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <ImageIcon class="size-4 shrink-0" />
            <span class="truncate">{{ file?.name }}</span>
          </CardTitle>
          <CardDescription>
            {{ t('{width} × {height} px', { width: cutout.width, height: cutout.height }) }}
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset">
              <RotateCcw />
              {{ t('New image') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <div class="flex justify-center">
            <img
              v-if="showOriginal ? originalUrl : result"
              :src="showOriginal ? originalUrl! : result!.url"
              :alt="showOriginal ? t('The original image') : t('The image without its background')"
              class="checkerboard max-h-[65vh] max-w-full rounded-lg border"
            >
          </div>
          <div class="flex justify-center">
            <Button variant="outline" size="sm" :aria-pressed="showOriginal" @click="showOriginal = !showOriginal">
              {{ showOriginal ? t('Show result') : t('Show original') }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card class="self-start">
        <CardContent class="space-y-5">
          <div class="space-y-2">
            <h3 id="background-label" class="text-sm font-semibold">{{ t('Background') }}</h3>
            <div role="radiogroup" aria-labelledby="background-label" class="grid gap-1.5">
              <button
                v-for="option in BACKGROUNDS"
                :key="option.value"
                type="button"
                role="radio"
                :aria-checked="background === option.value"
                class="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm transition-colors"
                :class="background === option.value ? 'border-primary bg-accent font-medium' : 'hover:bg-accent/50'"
                @click="background = option.value; showOriginal = false"
              >
                <span
                  class="size-5 rounded border"
                  :class="{ checkerboard: option.value === 'transparent' }"
                  :style="option.value === 'transparent' ? {} : { backgroundColor: option.value === 'white' ? '#ffffff' : color }"
                />
                {{ option.label }}
              </button>
            </div>
            <label v-if="background === 'color'" class="flex items-center justify-between gap-2 text-sm">
              {{ t('Choose a colour') }}
              <input v-model.lazy="color" type="color" class="h-9 w-16 cursor-pointer rounded-md border bg-transparent p-1">
            </label>
          </div>

          <template v-if="result">
            <p class="text-sm">
              <span class="font-medium break-all">{{ result.name }}</span><br>
              <span class="text-muted-foreground">{{ formatSize(result.size) }}</span>
            </p>
            <Button as-child class="w-full">
              <a :href="result.url" :download="result.name">
                <Download />
                {{ t('Download image') }}
              </a>
            </Button>
          </template>
        </CardContent>
      </Card>
    </div>
  </div>
</template>

<style scoped>
/* What "transparent" looks like in image editors */
.checkerboard {
  background: repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 0 0 / 20px 20px;
}
</style>
