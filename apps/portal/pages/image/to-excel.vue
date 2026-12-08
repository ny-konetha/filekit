<script setup lang="ts">
import { Sheet } from '@lucide/vue'

useToolSeo('/image/to-excel')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">Image</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Sheet class="size-7" />
        Image to Excel
      </h1>
      <p class="text-muted-foreground">
        Turn photos, scans or screenshots of tables into an Excel spreadsheet. Rows and columns are kept, numbers become
        real numbers you can calculate with, and bold text and cell colours are copied. Each image becomes its own sheet.
        English and Chinese are supported.
      </p>
    </header>

    <ImageBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-excel"
      :max-images="10"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      result-extension="xlsx"
      result-label="Excel"
      action-label="Convert to Excel"
      :preview="false"
      default-file-name="tables.xlsx"
      busy-label="Reading tables…"
      busy-hint="This takes a few seconds per image."
    />
  </div>
</template>
