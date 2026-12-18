<script setup lang="ts">
import { FileDown } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/compress')

const config = useRuntimeConfig()

const LEVELS: OptionGroup = {
  name: 'level',
  label: t('Compression'),
  options: [
    { value: 'recommended', label: t('Recommended'), hint: t('Much smaller, still sharp on screen and for printing (150 DPI images)') },
    { value: 'strong', label: t('Strong'), hint: t('Smallest file, for email and the web (96 DPI images)') },
    { value: 'lossless', label: t('Lossless'), hint: t('Exactly the same quality; saves less') },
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
        {{ t('Compress PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make a PDF smaller for email and uploads. Scans and photos shrink the most. Text stays sharp and selectable: only images are reduced.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/pdf/compress"
      :accept="['application/pdf']"
      :hint="t('PDF · up to 50 MB')"
      :fields="fields"
      result-extension="pdf"
      result-label="PDF"
      file-name-suffix="-compressed"
      :action-label="t('Compress PDF')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Compressing…')"
      show-saving
    >
      <template #default="{ disabled }">
        <OptionPicker v-model="level" :group="LEVELS" :disabled="disabled" />
      </template>
    </FileConvertTool>
  </div>
</template>
