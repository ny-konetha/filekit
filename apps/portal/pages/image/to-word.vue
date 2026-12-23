<script setup lang="ts">
import { FilePenLine } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/to-word')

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
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FilePenLine class="size-7" />
        {{ t('Image to Word') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn photos, scans or screenshots of documents into an editable Word file. The text is read with OCR (English, Chinese and Khmer), and its layout is kept: headings, bold text, colours, alignment and tables. Each image becomes a page.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-word"
      :max-files="10"
      :option-groups="OPTIONS"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      result-extension="docx"
      result-label="Word"
      :action-label="t('Convert to Word')"
      :preview="false"
      default-file-name="document.docx"
      :busy-label="t('Reading text…')"
      :busy-hint="t('This takes a few seconds per image, and longer for a full page of Khmer.')"
    />
  </div>
</template>
