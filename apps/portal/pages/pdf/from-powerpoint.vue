<script setup lang="ts">
import { Presentation } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/from-powerpoint')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Presentation class="size-7" />
        {{ t('PowerPoint to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn a PowerPoint presentation into a PDF that anyone can open, with one page per slide. Fonts, pictures, charts and tables are kept. Works with .pptx, .ppt and slide shows (.ppsx, .pps).') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOfficeUrl"
      endpoint="/powerpoint/to-pdf"
      :accept="['.pptx', '.ppt', '.ppsx', '.pps']"
      :hint="t('PPTX or PPT · up to 50 MB')"
      result-extension="pdf"
      result-label="PDF"
      :action-label="t('Convert to PDF')"
      :new-file-label="t('New file')"
      :busy-label="t('Converting to PDF…')"
      :busy-hint="t('This usually takes a few seconds.')"
    />
  </div>
</template>
