<script setup lang="ts">
import { FileImage } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/to-pdf')

const config = useRuntimeConfig()

const OPTIONS: OptionGroup[] = [
  {
    name: 'page_size',
    label: t('Page size'),
    options: [
      { value: 'fit', label: t('Fit to image'), hint: t('Each page is the size of its image') },
      { value: 'a4', label: 'A4', hint: t('210 × 297 mm with a margin') },
      { value: 'letter', label: t('Letter'), hint: t('8.5 × 11 in with a margin') },
    ],
  },
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileImage class="size-7" />
        {{ t('Convert Images to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Combine photos, scans or screenshots into one PDF, one page per image. Images keep their full quality.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/image/to-pdf"
      :option-groups="OPTIONS"
      :max-files="30"
    />
  </div>
</template>
