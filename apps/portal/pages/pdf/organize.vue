<script setup lang="ts">
import { LayoutGrid } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/organize')
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <LayoutGrid class="size-7" />
        {{ t('Organize PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Reorder, rotate and delete the pages of a PDF. Drag pages into a new order, then save. Your PDF is edited in your browser and never uploaded.') }}
      </p>
    </header>

    <PdfOrganizer mode="organize" file-name-suffix="-organized" />
  </div>
</template>
