<script setup lang="ts">
import { FileDown } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/compress')
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileDown class="size-7" />
        {{ t('Compress PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make a PDF smaller for email and uploads. Scans and photos shrink the most. Text stays sharp and selectable: only images are reduced.') }}
      </p>
    </header>

    <CompressPdfTool />

    <RelatedTools :tools="['/pdf/compress-to-size', '/image/compress', '/pdf/split', '/pdf/delete-pages']" />
  </div>
</template>
