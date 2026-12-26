<script setup lang="ts">
import { FileType, Info } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/from-document')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileType class="size-7" />
        {{ t('Pages, ODT & RTF to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn a document you can\'t open into a PDF that opens everywhere. Works with Apple\'s Pages and Numbers, OpenDocument files from LibreOffice (.odt, .ods, .odp) and RTF documents.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOfficeUrl"
      endpoint="/document/to-pdf"
      :accept="['.pages', '.numbers', '.odt', '.ods', '.odp', '.rtf', '.ott', '.ots', '.otp']"
      :hint="t('Pages, Numbers, ODT, ODS, ODP or RTF · up to 50 MB')"
      result-extension="pdf"
      result-label="PDF"
      :action-label="t('Convert to PDF')"
      :new-file-label="t('New file')"
      :busy-label="t('Converting to PDF…')"
      :busy-hint="t('This usually takes a few seconds.')"
    />

    <p class="text-muted-foreground flex gap-2 text-sm">
      <Info class="mt-0.5 size-4 shrink-0" />
      {{ t('Numbers spreadsheets come across as plain tables: some formatting, such as currency symbols, can be lost. Keynote presentations can\'t be converted yet.') }}
    </p>

    <AboutFileTypes :slugs="['pages', 'numbers', 'keynote', 'odt', 'rtf']" />

    <RelatedTools :tools="['/pdf/from-word', '/pdf/merge']" />
  </div>
</template>
