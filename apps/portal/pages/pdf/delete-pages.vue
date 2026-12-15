<script setup lang="ts">
import { FileMinus } from '@lucide/vue'

useToolSeo('/pdf/delete-pages')
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileMinus class="size-7" />
        Delete PDF Pages
      </h1>
      <p class="text-muted-foreground">
        Remove unwanted pages from a PDF. Select the pages to delete, check the result, and save the new PDF. It all happens in your browser.
      </p>
    </header>

    <PdfOrganizer mode="delete" file-name-suffix="-edited" />
  </div>
</template>
