<script setup lang="ts">
import { Table2 } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/from-excel')

const config = useRuntimeConfig()

const LAYOUTS: OptionGroup = {
  name: 'layout',
  label: t('Page layout'),
  options: [
    { value: 'fit', label: t('Fit all columns on the page'), hint: t('Wide sheets are made smaller and turned sideways, so no column ends up on another page') },
    { value: 'original', label: t('As set in Excel'), hint: t('Uses the print settings saved in the file; wide sheets may take several pages') },
  ],
}

const layout = ref('fit')
const fields = computed(() => ({ layout: layout.value }))
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Table2 class="size-7" />
        {{ t('Excel to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Turn an Excel workbook into a PDF that is ready to send or print. Wide sheets are made to fit the page instead of being cut off, and charts, colours and number formats are kept. Works with .xlsx, .xlsm and older .xls files.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOfficeUrl"
      endpoint="/excel/to-pdf"
      :accept="['.xlsx', '.xls', '.xlsm']"
      :hint="t('XLSX or XLS · up to 50 MB')"
      :fields="fields"
      result-extension="pdf"
      result-label="PDF"
      :action-label="t('Convert to PDF')"
      :new-file-label="t('New file')"
      :busy-label="t('Converting to PDF…')"
      :busy-hint="t('This usually takes a few seconds.')"
    >
      <template #default="{ disabled }">
        <OptionPicker v-model="layout" :group="LAYOUTS" :disabled="disabled" />
      </template>
    </FileConvertTool>

    <RelatedTools :tools="['/pdf/to-excel', '/pdf/merge']" />
  </div>
</template>
