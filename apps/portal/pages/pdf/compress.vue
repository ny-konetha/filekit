<script setup lang="ts">
import { FileDown } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'

useToolSeo('/pdf/compress')

const config = useRuntimeConfig()

const LEVELS: OptionGroup = {
  name: 'level',
  label: 'Compression',
  options: [
    { value: 'recommended', label: 'Recommended', hint: 'Much smaller, still sharp on screen and for printing (150 DPI images)' },
    { value: 'strong', label: 'Strong', hint: 'Smallest file, for email and the web (96 DPI images)' },
    { value: 'lossless', label: 'Lossless', hint: 'Exactly the same quality; saves less' },
  ],
}

const level = ref('recommended')
const fields = computed(() => ({ level: level.value }))
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileDown class="size-7" />
        Compress PDF
      </h1>
      <p class="text-muted-foreground">
        Make a PDF smaller for email and uploads. Scans and photos shrink the most. Text stays sharp and selectable: only
        images are reduced.
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/pdf/compress"
      :accept="['application/pdf']"
      hint="PDF · up to 50 MB"
      :fields="fields"
      result-extension="pdf"
      result-label="PDF"
      file-name-suffix="-compressed"
      action-label="Compress PDF"
      new-file-label="New PDF"
      busy-label="Compressing…"
      show-saving
    >
      <template #default="{ disabled }">
        <OptionPicker v-model="level" :group="LEVELS" :disabled="disabled" />
      </template>
    </FileConvertTool>
  </div>
</template>
