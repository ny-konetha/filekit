<script setup lang="ts">
import { FileInput } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/from-word')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileInput class="size-7" />
        {{ t('Word to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn a Word document into a PDF that looks the same on every device. Fonts, pictures, tables, headers and page numbers are kept. Works with .docx and older .doc files.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOfficeUrl"
      endpoint="/word/to-pdf"
      :accept="['.docx', '.doc']"
      :hint="t('DOCX or DOC · up to 50 MB')"
      result-extension="pdf"
      result-label="PDF"
      :action-label="t('Convert to PDF')"
      :new-file-label="t('New file')"
      :busy-label="t('Converting to PDF…')"
      :busy-hint="t('This usually takes a few seconds.')"
    />
  </div>
</template>
