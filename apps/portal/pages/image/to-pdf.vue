<script setup lang="ts">
import { FileImage } from '@lucide/vue'
import type { OptionGroup } from '@/components/ImagesToPdfTool.vue'

useToolSeo('/image/to-pdf')

const config = useRuntimeConfig()

const OPTIONS: OptionGroup[] = [
  {
    name: 'page_size',
    label: 'Page size',
    options: [
      { value: 'fit', label: 'Fit to image', hint: 'Each page is the size of its image' },
      { value: 'a4', label: 'A4', hint: '210 × 297 mm with a margin' },
      { value: 'letter', label: 'Letter', hint: '8.5 × 11 in with a margin' },
    ],
  },
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">Image</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileImage class="size-7" />
        Convert Images to PDF
      </h1>
      <p class="text-muted-foreground">
        Combine photos, scans or screenshots into one PDF, one page per image. Images keep their full quality.
      </p>
    </header>

    <ImagesToPdfTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/image/to-pdf"
      :option-groups="OPTIONS"
      :max-images="30"
    />
  </div>
</template>
