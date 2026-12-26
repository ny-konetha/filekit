<script setup lang="ts">
import { ArrowRightLeft } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'
import { type OutputType, processImage } from '@/lib/imageProcess'

useToolSeo('/image/convert')

const FORMATS: OptionGroup = {
  name: 'format',
  label: t('Convert to'),
  options: [
    { value: 'image/jpeg', label: 'JPG', hint: t('Opens everywhere. Best for photos; no transparency.') },
    { value: 'image/png', label: 'PNG', hint: t('Lossless, keeps transparency. Larger files.') },
    { value: 'image/webp', label: 'WebP', hint: t('Small files with transparency, for the web.') },
  ],
}

const format = ref('image/jpeg')
const quality = ref(90)

const process = computed(() => {
  const options = { type: format.value as OutputType, quality: quality.value / 100 }
  return (file: File) => processImage(file, options)
})
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <ArrowRightLeft class="size-7" />
        {{ t('Convert Images') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert HEIC (iPhone photos) to JPG, PNG to WebP, WebP to JPG and more. Convert many images at once, right in your browser: nothing is uploaded.') }}
      </p>
    </header>

    <ImageBrowserTool :process="process" :action-label="t('Convert images')" zip-name="converted-images.zip">
      <template #default="{ disabled }">
        <OptionPicker v-model="format" :group="FORMATS" :disabled="disabled" />
        <QualityField v-if="format !== 'image/png'" v-model="quality" :disabled="disabled" />
      </template>
    </ImageBrowserTool>

    <AboutFileTypes :slugs="['webp', 'avif', 'heic']" />
  </div>
</template>
