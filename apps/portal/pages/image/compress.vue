<script setup lang="ts">
import { ImageDown } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'
import { type OutputType, processImage } from '@/lib/imageProcess'

useToolSeo('/image/compress')

const FORMATS: OptionGroup = {
  name: 'format',
  label: t('Save as'),
  options: [
    { value: 'original', label: t('Same format'), hint: t('JPG stays JPG, PNG stays PNG. HEIC becomes JPG.') },
    { value: 'image/webp', label: 'WebP', hint: t('Usually the smallest. Keeps transparency.') },
    { value: 'image/jpeg', label: 'JPG', hint: t('Works everywhere. Best for photos.') },
  ],
}

// Longest side, in pixels; 0 keeps the size
const MAX_SIDES = [0, 3840, 2560, 1920, 1280]

const format = ref('original')
const quality = ref(75)
const maxSide = ref(0)

const process = computed(() => {
  const options = {
    type: format.value as OutputType | 'original',
    quality: quality.value / 100,
    keepSmaller: true,
    suffix: '-compressed',
    size: (width: number, height: number) => {
      const scale = maxSide.value ? Math.min(1, maxSide.value / Math.max(width, height)) : 1
      return { width: width * scale, height: height * scale }
    },
  }
  return (file: File) => processImage(file, options)
})
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <ImageDown class="size-7" />
        {{ t('Compress Images') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make JPG, PNG, WebP and HEIC images smaller, for email, websites and uploads with size limits. Images are compressed in your browser, so they\'re never uploaded anywhere.') }}
      </p>
    </header>

    <ImageBrowserTool :process="process" :action-label="t('Compress images')" zip-name="compressed-images.zip">
      <template #default="{ disabled }">
        <OptionPicker v-model="format" :group="FORMATS" :disabled="disabled" />
        <QualityField
          v-model="quality"
          :disabled="disabled"
          :hint="t('75% is a good balance. PNG ignores quality: to shrink a PNG a lot, save it as WebP.')"
        />
        <div class="space-y-2">
          <label for="max-side" class="text-sm font-semibold">{{ t('Maximum size') }}</label>
          <select
            id="max-side"
            v-model.number="maxSide"
            :disabled="disabled"
            class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
          >
            <option v-for="side in MAX_SIDES" :key="side" :value="side">
              {{ side ? t('{side} px (longest side)', { side }) : t('Keep the original size') }}
            </option>
          </select>
          <p class="text-muted-foreground text-xs">{{ t('Shrinking large photos saves the most space.') }}</p>
        </div>
      </template>
    </ImageBrowserTool>
  </div>
</template>
