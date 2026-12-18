<script setup lang="ts">
import { Scaling } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'
import { processImage } from '@/lib/imageProcess'

useToolSeo('/image/resize')

const MODES: OptionGroup = {
  name: 'mode',
  label: t('Resize by'),
  options: [
    { value: 'percent', label: t('Percentage'), hint: t('e.g. 50% makes each side half as long') },
    { value: 'pixels', label: t('Width and height'), hint: t('Set the size in pixels') },
  ],
}
const PRESETS = [25, 50, 75]

const mode = ref('percent')
const percent = ref<number | ''>(50)
const width = ref<number | ''>('')
const height = ref<number | ''>('')
const keepRatio = ref(true)

const valid = (n: number | '', max: number) => typeof n === 'number' && n >= 1 && n <= max
const canProcess = computed(() => mode.value === 'percent'
  ? valid(percent.value, 1000)
  : (valid(width.value, 20000) || valid(height.value, 20000))
    && (width.value === '' || valid(width.value, 20000))
    && (height.value === '' || valid(height.value, 20000)))

interface Settings {
  mode: string
  percent: number
  width: number | null
  height: number | null
  keepRatio: boolean
}

function newSize(s: Settings, w: number, h: number) {
  if (s.mode === 'percent')
    return { width: w * s.percent / 100, height: h * s.percent / 100 }
  if (!s.keepRatio)
    return { width: s.width ?? w, height: s.height ?? h }
  // Keep the shape: fit inside the box (a missing side follows the other)
  const scale = Math.min(s.width ? s.width / w : Infinity, s.height ? s.height / h : Infinity)
  return { width: w * scale, height: h * scale }
}

// A new function whenever a setting changes, which clears old results
const process = computed(() => {
  const settings: Settings = {
    mode: mode.value,
    percent: Number(percent.value),
    width: width.value === '' ? null : width.value,
    height: height.value === '' ? null : height.value,
    keepRatio: keepRatio.value,
  }
  const size = (w: number, h: number) => newSize(settings, w, h)
  return (file: File) => processImage(file, { type: 'original', quality: 0.92, size, suffix: '-resized' })
})

const inputClass = 'border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3 disabled:opacity-50'
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Scaling class="size-7" />
        {{ t('Resize Images') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Change the size of JPG, PNG, WebP and HEIC images by percentage or to an exact width and height. Resize many images at once, right in your browser: nothing is uploaded.') }}
      </p>
    </header>

    <ImageBrowserTool :process="process" :can-process="canProcess" :action-label="t('Resize images')" zip-name="resized-images.zip">
      <template #default="{ disabled }">
        <OptionPicker v-model="mode" :group="MODES" :disabled="disabled" />

        <div v-if="mode === 'percent'" class="space-y-2">
          <label for="percent" class="text-sm font-semibold">{{ t('Percentage') }}</label>
          <div class="flex gap-2">
            <button
              v-for="preset in PRESETS"
              :key="preset"
              type="button"
              :disabled="disabled"
              class="flex-1 rounded-md border py-1.5 text-sm transition-colors disabled:opacity-50"
              :class="percent === preset ? 'border-primary bg-accent' : 'hover:bg-accent/50'"
              @click="percent = preset"
            >
              {{ preset }}%
            </button>
          </div>
          <input id="percent" v-model.number="percent" type="number" min="1" max="1000" :disabled="disabled" :class="inputClass">
        </div>

        <div v-else class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="width" class="text-sm font-semibold">{{ t('Width (px)') }}</label>
              <input id="width" v-model.number="width" type="number" min="1" max="20000" :placeholder="t('Auto')" :disabled="disabled" :class="inputClass">
            </div>
            <div class="space-y-1">
              <label for="height" class="text-sm font-semibold">{{ t('Height (px)') }}</label>
              <input id="height" v-model.number="height" type="number" min="1" max="20000" :placeholder="t('Auto')" :disabled="disabled" :class="inputClass">
            </div>
          </div>
          <label class="flex items-center gap-2 text-sm">
            <input v-model="keepRatio" type="checkbox" :disabled="disabled" class="accent-primary size-4">
            {{ t('Keep the aspect ratio') }}
          </label>
          <p class="text-muted-foreground text-xs">
            <template v-if="keepRatio">{{ t('Images fit inside this size without being stretched. Leave one side empty to set only the other.') }}</template>
            <template v-else>{{ t('Images are stretched to exactly this size. An empty side keeps its original length.') }}</template>
          </p>
        </div>
      </template>
    </ImageBrowserTool>
  </div>
</template>
