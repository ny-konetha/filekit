<script setup lang="ts">
import { RotateCw } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/rotate')
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <RotateCw class="size-7" />
        {{ t('Rotate PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Rotate the pages of a PDF: all at once, or just the ones that are sideways or upside down. The rotation is saved in the PDF, without losing quality.') }}
      </p>
    </header>

    <PdfOrganizer mode="rotate" file-name-suffix="-rotated" />
  </div>
</template>
