<script setup lang="ts">
import { FileType } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/to-text-pdf')

const config = useRuntimeConfig()

const OPTIONS: OptionGroup[] = [
  {
    name: 'language',
    label: t('Language of the text'),
    options: [
      { value: 'auto', label: t('Automatic'), hint: t('Finds out the language of each image') },
      { value: 'en-zh', label: t('English or Chinese'), hint: t('Also numbers and other Latin letters') },
      { value: 'km', label: t('Khmer'), hint: t('Khmer, also with English in it') },
    ],
  },
  {
    name: 'layout',
    label: t('Layout'),
    options: [
      { value: 'original', label: t('Keep original layout'), hint: t('Same positions, font sizes, bold, colours and table lines') },
      { value: 'flow', label: t('Plain text'), hint: t('Text rebuilt as simple headings and paragraphs') },
    ],
  },
  {
    name: 'page_size',
    label: t('Page size'),
    options: [
      { value: 'a4', label: 'A4', hint: t('210 × 297 mm') },
      { value: 'letter', label: t('Letter'), hint: t('8.5 × 11 in') },
    ],
  },
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileType class="size-7" />
        {{ t('Image to Text PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Read the text in photos, scans or screenshots with OCR and get a typed PDF document with real, selectable text. Keep the original layout (alignment, tables, font sizes, bold and colours) or get plain paragraphs. Pictures and logos are not included. English, Chinese and Khmer are supported.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-text-pdf"
      :option-groups="OPTIONS"
      one-per-request
      :max-files="10"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      file-name-suffix="-text"
      default-file-name="text.pdf"
      :busy-label="t('Reading text…')"
      :busy-hint="t('This takes a few seconds per image, and longer for a full page of Khmer.')"
    />
  </div>
</template>
