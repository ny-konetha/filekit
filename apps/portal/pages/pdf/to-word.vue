<script setup lang="ts">
import { ScrollText } from '@lucide/vue'
import { localePath, t } from '@/lib/i18n'
import { findGuide } from '@/lib/tools'

useToolSeo('/pdf/to-word')

const config = useRuntimeConfig()
const GUIDE = findGuide('/guides/pdf-to-word')
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <ScrollText class="size-7" />
        {{ t('PDF to Word') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn a PDF into a Word document you can edit. Paragraphs are joined back together, and headings, fonts, bold, italics, colours and tables are kept. Khmer text comes out right, and scanned pages are read with OCR in English, Chinese or Khmer. Images and drawings are not copied, only the text and tables.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/pdf/to-word"
      :accept="['application/pdf']"
      :hint="t('PDF · up to 50 pages (10 if scanned), 50 MB')"
      result-extension="docx"
      result-label="Word"
      :action-label="t('Convert to Word')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Converting to Word…')"
      :busy-hint="t('Text PDFs take a moment. Scanned pages take a few seconds each, and Khmer longer.')"
    />

    <p class="text-muted-foreground mx-auto mt-16 max-w-3xl text-sm">
      {{ t('Choosing a method, adding back pictures and fixing common problems:') }}
      <NuxtLink :to="localePath(GUIDE.to)" class="text-primary font-medium underline underline-offset-4">{{ t('read the full guide') }}</NuxtLink>
    </p>

    <RelatedTools :tools="['/pdf/to-excel', '/pdf/from-word']" />
  </div>
</template>
