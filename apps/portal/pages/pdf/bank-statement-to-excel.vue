<script setup lang="ts">
import { Landmark } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

// The same converter as PDF to Excel, explained for bank statements
useToolSeo('/pdf/bank-statement-to-excel')

const config = useRuntimeConfig()

const SHEETS: OptionGroup = {
  name: 'sheets',
  label: t('Sheets'),
  options: [
    { value: 'one', label: t('All pages on one sheet'), hint: t('One list of transactions: the account details and column headings that repeat on every page are kept once') },
    { value: 'per-page', label: t('One sheet for each page'), hint: t('Each page of the PDF on a sheet of its own') },
  ],
}

const sheets = ref('one')
const fields = computed(() => ({ sheets: sheets.value }))

const STEPS = [
  { title: t('Download your statement'), text: t('Save it as a PDF from your online banking. If it asks for a password when you open it, remove the password with Unlock PDF first.') },
  { title: t('Convert it'), text: t('Choose the PDF here and press "Convert to Excel". Each page takes a few seconds.') },
  { title: t('Check and use it'), text: t('Download the XLSX file: all transactions on one sheet, or one sheet for each page. Compare the last balance with your statement before you use the figures.') },
]

const WORKS_WELL = [
  t('Statements downloaded from online banking, and scanned or printed ones'),
  t('Separate debit and credit columns, or one amount column'),
  t('Amounts with a minus sign, in brackets like (45.00), or marked CR and DR: they become numbers you can add up'),
  t('Descriptions that run onto a second line, which stay in one cell'),
]

const CHECK = [
  t('The last balance, compared with your statement, especially for scans'),
  t('Dates, which are kept as text exactly as written; Excel\'s DATEVALUE function can turn them into dates'),
  t('The account details and page headers above the transactions, which you may want to delete'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Landmark class="size-7" />
        {{ t('Bank Statement to Excel') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert a PDF bank statement to an Excel spreadsheet online, for free. Dates, descriptions, debits, credits and balances go into their own columns, and amounts become real numbers, ready for budgeting, bookkeeping or your tax return. Scanned statements work too.') }}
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
      file-name-suffix="-transactions"
      :action-label="t('Convert to Excel')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Reading transactions…')"
      :busy-hint="t('This takes a few seconds per page.')"
    >
      <template #default="{ disabled }">
        <OptionPicker v-model="sheets" :group="SHEETS" :disabled="disabled" />
      </template>
    </FileConvertTool>

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert a bank statement to Excel') }}</h2>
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

    <RelatedTools :tools="['/pdf/unlock', '/pdf/to-excel', '/image/to-excel', '/pdf/delete-pages']" />
  </div>
</template>
