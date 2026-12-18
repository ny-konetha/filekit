<script setup lang="ts">
import { Crop, Download, FlipHorizontal2, FlipVertical2, ImageIcon, LoaderCircle, RotateCcw, RotateCcwSquare, RotateCwSquare, ShieldCheck, Undo2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import { cropImage, type CropRect, fitRect, type Orientation, orientedSize, renderOriented, roundRect } from '@/lib/imageCrop'
import {
  decodeImage,
  FORMAT_NAMES,
  formatSize,
  IMAGE_ACCEPT,
  IMAGE_FORMATS_HINT,
  ImageProcessError,
  outputName,
  outputType,
  type OutputType,
} from '@/lib/imageProcess'

useToolSeo('/image/crop')

const MAX_FILE_SIZE = 50 * 1024 * 1024

const RATIOS: { label: string, value: number | 'original' | null }[] = [
  { label: t('Free|shape'), value: null },
  { label: t('Original'), value: 'original' },
  { label: t('Square 1:1'), value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '16:9', value: 16 / 9 },
  { label: t('Portrait 4:5'), value: 4 / 5 },
  { label: t('Story 9:16'), value: 9 / 16 },
]
const FORMATS: { label: string, value: OutputType | 'original' }[] = [
  { label: t('Same format'), value: 'original' },
  { label: 'JPG', value: 'image/jpeg' },
  { label: 'PNG', value: 'image/png' },
  { label: 'WebP', value: 'image/webp' },
]
const NO_TURN: Orientation = { rotation: 0, flipX: false, flipY: false }

const file = ref<File | null>(null)
const bitmap = shallowRef<ImageBitmap | null>(null)
const opening = ref(false)
const shown = ref<{ url: string, width: number, height: number } | null>(null)
const orientation = ref<Orientation>({ ...NO_TURN })
const ratio = ref(0) // index in RATIOS
const rect = ref<CropRect>({ x: 0, y: 0, width: 1, height: 1 })
const format = ref<OutputType | 'original'>('original')
const result = ref<{ url: string, name: string, size: number, width: number, height: number } | null>(null)
const saving = ref(false)
const error = ref<string | null>(null)

const size = computed(() => bitmap.value ? orientedSize(bitmap.value.width, bitmap.value.height, orientation.value.rotation) : null)
const aspect = computed(() => {
  const value = RATIOS[ratio.value]!.value
  if (value === 'original')
    return size.value ? size.value.width / size.value.height : null // as turned now
  return value
})
const pixels = computed(() => size.value ? roundRect(rect.value, size.value.width, size.value.height) : null)
const type = computed(() => file.value ? outputType(file.value, format.value) : 'image/png')

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}
watch([rect, orientation, format], clearResult, { deep: true })

/** Show the image as it is now turned, and select all of it (in the chosen shape). */
async function redraw() {
  if (!bitmap.value)
    return
  const next = await renderOriented(bitmap.value, orientation.value)
  if (shown.value)
    URL.revokeObjectURL(shown.value.url)
  shown.value = next
  rect.value = fitRect(next.width, next.height, aspect.value)
}

watch(aspect, (value) => {
  if (size.value)
    rect.value = fitRect(size.value.width, size.value.height, value)
})

async function onSelect(selected: File) {
  reset()
  file.value = selected
  opening.value = true
  try {
    bitmap.value = await decodeImage(selected)
    await redraw()
  }
  catch (err: any) {
    error.value = err instanceof ImageProcessError ? err.message : t('Could not open this image.')
    reset(false)
  }
  finally {
    opening.value = false
  }
}

function turn(change: Partial<Orientation> | ((o: Orientation) => Partial<Orientation>)) {
  const current = orientation.value
  orientation.value = { ...current, ...(typeof change === 'function' ? change(current) : change) }
  void redraw()
}
const rotate = (degrees: 90 | -90) => turn(o => ({ rotation: (((o.rotation + degrees) % 360) + 360) % 360 as Orientation['rotation'] }))

/** Typed sizes: keep the box's centre, stay inside the image, follow the shape if one is chosen. */
function setSize(side: 'width' | 'height', event: Event) {
  if (!size.value)
    return
  const value = Math.max(1, Number((event.target as HTMLInputElement).value) || 1)
  let width = side === 'width' ? Math.min(value, size.value.width) : rect.value.width
  let height = side === 'height' ? Math.min(value, size.value.height) : rect.value.height
  if (aspect.value) {
    if (side === 'width')
      height = width / aspect.value
    else
      width = height * aspect.value
    const fit = Math.min(1, size.value.width / width, size.value.height / height)
    width *= fit
    height *= fit
  }
  const cx = rect.value.x + rect.value.width / 2
  const cy = rect.value.y + rect.value.height / 2
  rect.value = {
    x: Math.min(Math.max(0, cx - width / 2), size.value.width - width),
    y: Math.min(Math.max(0, cy - height / 2), size.value.height - height),
    width,
    height,
  }
}

async function save() {
  if (!bitmap.value || !file.value)
    return
  saving.value = true
  error.value = null
  clearResult()
  try {
    const blob = await cropImage(bitmap.value, orientation.value, rect.value, type.value)
    const { width, height } = pixels.value!
    result.value = { url: URL.createObjectURL(blob), name: outputName(file.value, type.value, '-cropped'), size: blob.size, width, height }
  }
  catch (err: any) {
    error.value = err instanceof ImageProcessError ? err.message : t('Could not crop this image.')
  }
  finally {
    saving.value = false
  }
}

function startOver() {
  orientation.value = { ...NO_TURN }
  ratio.value = 0
  void redraw()
}

function reset(clearError = true) {
  clearResult()
  bitmap.value?.close()
  bitmap.value = null
  if (shown.value)
    URL.revokeObjectURL(shown.value.url)
  shown.value = null
  file.value = null
  orientation.value = { ...NO_TURN }
  if (clearError)
    error.value = null
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Crop class="size-7" />
        {{ t('Crop Image') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Cut an image down to the part you want: drag the box, pick a shape like square or 16:9, or type an exact size in pixels. You can rotate and flip it too. It all happens in your browser, so your image is never uploaded.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!shown">
      <div v-if="opening" class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-sm">
        <LoaderCircle class="size-4 animate-spin" />
        {{ t('Opening {name}…', { name: file?.name }) }}
      </div>
      <FileDropzone
        v-else
        :accept="IMAGE_ACCEPT"
        :max-size="MAX_FILE_SIZE"
        :hint="t('{formats} · up to {size}', { formats: t(IMAGE_FORMATS_HINT), size: formatSize(MAX_FILE_SIZE) })"
        @select="onSelect"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
        <ShieldCheck class="size-4" />
        {{ t('Your image is cropped on your device and never uploaded.') }}
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <!-- The image and the crop box -->
      <Card>
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <ImageIcon class="size-4 shrink-0" />
            <span class="truncate">{{ file?.name }}</span>
          </CardTitle>
          <CardDescription>
            {{ t('{width} × {height} px · {size}', { width: shown.width, height: shown.height, size: formatSize(file?.size ?? 0) }) }}
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" @click="reset()">
              <RotateCcw />
              {{ t('New image') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-3">
          <div class="bg-muted rounded-lg p-4">
            <ImageCropper v-model="rect" :src="shown.url" :width="shown.width" :height="shown.height" :aspect="aspect" />
          </div>
          <div class="flex flex-wrap items-center justify-center gap-1">
            <Button variant="outline" size="sm" @click="rotate(-90)">
              <RotateCcwSquare />
              {{ t('Rotate left') }}
            </Button>
            <Button variant="outline" size="sm" @click="rotate(90)">
              <RotateCwSquare />
              {{ t('Rotate right') }}
            </Button>
            <Button variant="outline" size="sm" :aria-pressed="orientation.flipX" @click="turn(o => ({ flipX: !o.flipX }))">
              <FlipHorizontal2 />
              {{ t('Flip') }}
            </Button>
            <Button variant="outline" size="sm" :aria-pressed="orientation.flipY" @click="turn(o => ({ flipY: !o.flipY }))">
              <FlipVertical2 />
              {{ t('Flip vertically') }}
            </Button>
            <Button variant="ghost" size="sm" @click="startOver">
              <Undo2 />
              {{ t('Start over') }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- Options -->
      <Card class="self-start">
        <CardContent class="space-y-5">
          <div class="space-y-2">
            <h3 id="ratio-label" class="text-sm font-semibold">{{ t('Shape') }}</h3>
            <div role="radiogroup" aria-labelledby="ratio-label" class="grid grid-cols-2 gap-1.5">
              <button
                v-for="(option, i) in RATIOS"
                :key="option.label"
                type="button"
                role="radio"
                :aria-checked="ratio === i"
                class="rounded-md border px-2 py-1.5 text-sm transition-colors"
                :class="ratio === i ? 'border-primary bg-accent font-medium' : 'hover:bg-accent/50'"
                @click="ratio = i"
              >
                {{ option.label }}
              </button>
            </div>
          </div>

          <div v-if="pixels" class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Size in pixels') }}</h3>
            <div class="flex items-center gap-2">
              <input
                :value="pixels.width"
                type="number"
                min="1"
                :max="shown.width"
                :aria-label="t('Width in pixels')"
                class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm tabular-nums outline-none focus-visible:ring-3"
                @change="setSize('width', $event)"
              >
              <span class="text-muted-foreground">×</span>
              <input
                :value="pixels.height"
                type="number"
                min="1"
                :max="shown.height"
                :aria-label="t('Height in pixels')"
                class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm tabular-nums outline-none focus-visible:ring-3"
                @change="setSize('height', $event)"
              >
            </div>
          </div>

          <div class="space-y-2">
            <label for="crop-format" class="text-sm font-semibold">{{ t('Save as') }}</label>
            <select
              id="crop-format"
              v-model="format"
              class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-3"
            >
              <option v-for="option in FORMATS" :key="option.label" :value="option.value">
                {{ option.value === 'original' ? `${option.label} (${FORMAT_NAMES[outputType(file!, 'original')]})` : option.label }}
              </option>
            </select>
          </div>

          <Button v-if="!result" class="w-full" :disabled="saving" @click="save">
            <LoaderCircle v-if="saving" class="animate-spin" />
            <Crop v-else />
            {{ saving ? t('Cropping…') : t('Crop image') }}
          </Button>
          <template v-else>
            <p class="text-sm">
              <span class="font-medium">{{ result.name }}</span><br>
              <span class="text-muted-foreground">{{ t('{width} × {height} px · {size}', { width: result.width, height: result.height, size: formatSize(result.size) }) }}</span>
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
