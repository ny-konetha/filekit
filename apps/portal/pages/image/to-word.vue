<script setup lang="ts">
import { FilePenLine } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/to-word')

const config = useRuntimeConfig()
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
        {{ t('Turn photos, scans or screenshots of documents into an editable Word file. The text is read with OCR (English and Chinese), and its layout is kept: headings, bold text, colours, alignment and tables. Each image becomes a page.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-word"
      :max-files="10"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      result-extension="docx"
      result-label="Word"
      :action-label="t('Convert to Word')"
      :preview="false"
      default-file-name="document.docx"
      :busy-label="t('Reading text…')"
      :busy-hint="t('This takes a few seconds per image.')"
    />
  </div>
</template>
