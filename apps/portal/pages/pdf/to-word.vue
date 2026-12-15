<script setup lang="ts">
import { ScrollText } from '@lucide/vue'

useToolSeo('/pdf/to-word')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <ScrollText class="size-7" />
        PDF to Word
      </h1>
      <p class="text-muted-foreground">
        Turn a PDF into a Word document you can edit. Paragraphs are joined back together, and headings, fonts, bold,
        italics, colours and tables are kept. Scanned pages are read with OCR (English and Chinese). Images and drawings
        are not copied, only the text and tables.
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/pdf/to-word"
      :accept="['application/pdf']"
      hint="PDF · up to 50 pages (10 if scanned), 50 MB"
      result-extension="docx"
      result-label="Word"
      action-label="Convert to Word"
      new-file-label="New PDF"
      busy-label="Converting to Word…"
      busy-hint="Text PDFs take a moment. Scanned pages take a few seconds each."
    />
  </div>
</template>
