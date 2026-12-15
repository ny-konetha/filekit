<script setup lang="ts">
import { FileSpreadsheet } from '@lucide/vue'

useToolSeo('/pdf/to-excel')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileSpreadsheet class="size-7" />
        PDF to Excel
      </h1>
      <p class="text-muted-foreground">
        Convert the tables in a PDF into an Excel spreadsheet, one sheet per page. Works on scanned PDFs too: pages are
        read with OCR (English and Chinese, up to 10 pages). Numbers become real numbers, and bold text and cell colours
        are kept.
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/pdf/to-excel"
      :accept="['application/pdf']"
      hint="PDF · up to 10 pages, 50 MB"
      result-extension="xlsx"
      result-label="Excel"
      action-label="Convert to Excel"
      new-file-label="New PDF"
      busy-label="Reading tables…"
      busy-hint="This takes a few seconds per page."
    />
  </div>
</template>
