<script setup lang="ts">
import { Sheet } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/to-excel')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Sheet class="size-7" />
        {{ t('Image to Excel') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn photos, scans or screenshots of tables into an Excel spreadsheet. Rows and columns are kept, numbers become real numbers you can calculate with, and bold text and cell colours are copied. Each image becomes its own sheet. English and Chinese are supported.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-excel"
      :max-files="10"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      result-extension="xlsx"
      result-label="Excel"
      :action-label="t('Convert to Excel')"
      :preview="false"
      default-file-name="tables.xlsx"
      :busy-label="t('Reading tables…')"
      :busy-hint="t('This takes a few seconds per image.')"
    />

    <RelatedTools :tools="['/pdf/to-excel', '/image/to-word']" />
  </div>
</template>
