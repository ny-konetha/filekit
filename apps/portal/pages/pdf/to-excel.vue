<script setup lang="ts">
import { FileSpreadsheet } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/to-excel')

const config = useRuntimeConfig()

const SHEETS: OptionGroup = {
  name: 'sheets',
  label: t('Sheets'),
  options: [
    { value: 'per-page', label: t('One sheet for each page'), hint: t('Each page of the PDF on a sheet of its own') },
    { value: 'one', label: t('All pages on one sheet'), hint: t('One long table: headings and page headers that repeat on every page are kept once') },
  ],
}

const LANGUAGE: OptionGroup = {
  name: 'language',
  label: t('Language of the text'),
  options: [
    { value: 'auto', label: t('Automatic'), hint: t('Finds out the language of each page') },
    { value: 'en-zh', label: t('English or Chinese'), hint: t('Also numbers and other Latin letters') },
    { value: 'km', label: t('Khmer'), hint: t('Khmer, also with English in it') },
  ],
}

const sheets = ref('per-page')
const language = ref('auto')
const fields = computed(() => ({ sheets: sheets.value, language: language.value }))

const STEPS = [
  { title: t('Choose your PDF'), text: t('Drag it onto the page or pick it from your device. Digital and scanned PDFs both work, up to 10 pages.') },
  { title: t('Convert it'), text: t('Press "Convert to Excel". Reading the tables takes a few seconds per page.') },
  { title: t('Download the spreadsheet'), text: t('You get an XLSX file with one sheet for each page, or all pages on one sheet. It opens in Excel, Google Sheets and LibreOffice.') },
]

const WORKS_WELL = [
  t('Tables with clear rows and columns, with or without lines around the cells'),
  t('Price lists, invoices, reports and bank statements'),
  t('Amounts, percentages and numbers with thousands separators'),
  t('Text in English, Chinese or Khmer, found automatically for each page; Khmer numerals become numbers too'),
]

const CHECK = [
  t('Important figures: every page is read with text recognition (OCR), which can make mistakes, above all on blurry scans'),
  t('Merged cells and cells with several lines of text, which may need some tidying'),
  t('With all pages on one sheet: page headers that change from page to page, such as dates, which are kept on every page'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileSpreadsheet class="size-7" />
        {{ t('PDF to Excel') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert a PDF to an Excel spreadsheet online, for free. Tables keep their rows and columns, numbers become real numbers you can calculate with, and bold text and cell colours are kept. Scanned PDFs work too.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/pdf/to-excel"
      :accept="['application/pdf']"
      :hint="t('PDF · up to 10 pages, 50 MB')"
      :fields="fields"
      result-extension="xlsx"
      result-label="Excel"
      :action-label="t('Convert to Excel')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Reading tables…')"
      :busy-hint="t('This takes a few seconds per page.')"
    >
      <template #default="{ disabled }">
        <OptionPicker v-model="sheets" :group="SHEETS" :disabled="disabled" />
        <OptionPicker v-model="language" :group="LANGUAGE" :disabled="disabled" />
      </template>
    </FileConvertTool>

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert a PDF to Excel') }}</h2>
      <ol class="grid gap-6 sm:grid-cols-3">
        <li v-for="(step, index) in STEPS" :key="step.title" class="space-y-1">
          <h3 class="font-medium">{{ index + 1 }}. {{ step.title }}</h3>
          <p class="text-muted-foreground text-sm leading-6">{{ step.text }}</p>
        </li>
      </ol>
    </section>

    <section aria-labelledby="expect-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="expect-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('What to expect from your spreadsheet') }}</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <div class="space-y-2">
          <h3 class="font-medium">{{ t('Works well') }}</h3>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in WORKS_WELL" :key="item">{{ item }}</li>
          </ul>
        </div>
        <div class="space-y-2">
          <h3 class="font-medium">{{ t('Check afterwards') }}</h3>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in CHECK" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
    </section>

    <RelatedTools :tools="['/pdf/bank-statement-to-excel', '/image/to-excel', '/pdf/from-excel', '/pdf/split']" />
  </div>
</template>
