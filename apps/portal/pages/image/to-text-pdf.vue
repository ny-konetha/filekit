<script setup lang="ts">
import { FileType } from '@lucide/vue'
import type { OptionGroup } from '@/components/ImagesToPdfTool.vue'

useToolSeo('/image/to-text-pdf')

const config = useRuntimeConfig()

const OPTIONS: OptionGroup[] = [
  {
    name: 'layout',
    label: 'Layout',
    options: [
      { value: 'original', label: 'Keep original layout', hint: 'Same positions, font sizes, bold, colours and table lines' },
      { value: 'flow', label: 'Plain text', hint: 'Text rebuilt as simple headings and paragraphs' },
    ],
  },
  {
    name: 'page_size',
    label: 'Page size',
    options: [
      { value: 'a4', label: 'A4', hint: '210 × 297 mm' },
      { value: 'letter', label: 'Letter', hint: '8.5 × 11 in' },
    ],
  },
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">Image</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileType class="size-7" />
        Image to Text PDF
      </h1>
      <p class="text-muted-foreground">
        Read the text in photos, scans or screenshots with OCR and get a typed PDF document with real, selectable text.
        Keep the original layout (alignment, tables, font sizes, bold and colours) or get plain paragraphs.
        Pictures and logos are not included. English and Chinese are supported.
      </p>
    </header>

    <ImagesToPdfTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-text-pdf"
      :option-groups="OPTIONS"
      :max-images="10"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      file-name-suffix="-text"
      default-file-name="text.pdf"
      busy-label="Reading text…"
      busy-hint="This takes a few seconds per image."
    />
  </div>
</template>
