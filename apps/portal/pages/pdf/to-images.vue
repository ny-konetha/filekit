<script setup lang="ts">
import { FileImage } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/to-images')
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileImage class="size-7" />
        {{ t('PDF to Images') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Save the pages of a PDF as JPG or PNG images, at the resolution you need. Convert every page or just the ones you choose. It all happens in your browser, so your PDF is never uploaded.') }}
      </p>
    </header>

    <PdfToImagesTool />
  </div>
</template>
