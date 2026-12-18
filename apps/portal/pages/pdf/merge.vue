<script setup lang="ts">
import { Combine } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/merge')

const config = useRuntimeConfig()
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Combine class="size-7" />
        {{ t('Merge PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Combine several PDFs into one file. Put them in the order you want with the arrows. Pages are copied as they are, so text, links and quality are unchanged.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/pdf/merge"
      :accept="['application/pdf']"
      item-name="PDF"
      :max-files="20"
      :min-files="2"
      default-file-name="merged.pdf"
      :action-label="t('Merge PDFs')"
      :busy-label="t('Merging…')"
    />
  </div>
</template>
