<script setup lang="ts">
import { FileSpreadsheet } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { localePath, t } from '@/lib/i18n'
import { findGuide } from '@/lib/tools'

useToolSeo('/pdf/to-excel')

const config = useRuntimeConfig()
const GUIDE = findGuide('/guides/pdf-to-excel')

const OPTIONS: OptionGroup[] = [
  {
    name: 'sheets',
    label: t('Sheets'),
    options: [
      { value: 'per-page', label: t('One sheet for each page'), hint: t('Each page on a sheet of its own; with several PDFs, named after its PDF') },
      { value: 'one', label: t('All pages on one sheet'), hint: t('One long table: headings and page headers that repeat on every page are kept once') },
    ],
  },
]

const STEPS = [
  { title: t('Choose your PDFs'), text: t('Drag them onto the page or pick them from your device: one PDF, or up to 10 into one workbook. Digital and scanned PDFs both work, up to 10 pages in total.') },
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

    <FileBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/pdf/to-excel"
      :accept="['application/pdf']"
      item-name="PDF"
      :max-files="10"
      :hint="t('PDF · up to 10 PDFs and 10 pages in total, 50 MB')"
      :option-groups="OPTIONS"
      result-extension="xlsx"
      result-label="Excel"
      default-file-name="tables.xlsx"
      :preview="false"
      :action-label="t('Convert to Excel')"
      :busy-label="t('Reading tables…')"
      :busy-hint="t('This takes a few seconds per page, and longer for a full page of Khmer.')"
    />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert a PDF to Excel') }}</h2>
      <ol class="grid gap-6 sm:grid-cols-3">
        <li v-for="(step, index) in STEPS" :key="step.title" class="space-y-1">
          <h3 class="font-medium">{{ index + 1 }}. {{ step.title }}</h3>
          <p class="text-muted-foreground text-sm leading-6">{{ step.text }}</p>
        </li>
      </ol>
      <p class="text-muted-foreground mt-6 text-sm">
        {{ t('Choosing a method, preparing your PDF and fixing common problems:') }}
        <NuxtLink :to="localePath(GUIDE.to)" class="text-primary font-medium underline underline-offset-4">{{ t('read the full guide') }}</NuxtLink>
      </p>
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
