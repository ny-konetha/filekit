<script setup lang="ts">
import { Sheet } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/to-excel')

const config = useRuntimeConfig()

const OPTIONS: OptionGroup[] = [
  {
    name: 'sheets',
    label: t('Sheets'),
    options: [
      { value: 'per-page', label: t('One sheet for each image'), hint: t('Each image on a sheet of its own, named after it') },
      { value: 'one', label: t('All images on one sheet'), hint: t('One long table in the order of the images: headings that repeat in each image are kept once') },
    ],
  },
  {
    name: 'language',
    label: t('Language of the text'),
    options: [
      { value: 'auto', label: t('Automatic'), hint: t('Finds out the language of each image') },
      { value: 'en-zh', label: t('English or Chinese'), hint: t('Also numbers and other Latin letters') },
      { value: 'km', label: t('Khmer'), hint: t('Khmer, also with English in it') },
    ],
  },
]

const STEPS = [
  { title: t('Add your images'), text: t('Drag in photos, scans or screenshots of tables: PNG, JPEG, WebP, BMP or TIFF. Add up to 10 and put them in the order you want.') },
  { title: t('Convert them'), text: t('Press "Convert to Excel". Reading the tables takes a few seconds per image.') },
  { title: t('Download the spreadsheet'), text: t('You get one XLSX file with a sheet for each image, named after it, or all images on one sheet. It opens in Excel, Google Sheets and LibreOffice.') },
]

const WORKS_WELL = [
  t('Screenshots of tables from websites, apps and emails'),
  t('Phone photos of printed price lists, invoices and timetables, even a little tilted or in uneven light'),
  t('Receipts: each item and its price on its own row'),
]

const CHECK = [
  t('Important figures, especially from blurry or dark photos, where similar characters like 5 and S can be confused'),
  t('Merged cells and cells with several lines of text, which may need some tidying'),
  t('Handwriting, which is often read wrong; printed text works best'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Sheet class="size-7" />
        {{ t('Image to Excel') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert a photo, scan or screenshot of a table to an Excel spreadsheet online, for free. Rows and columns are kept, numbers become real numbers you can calculate with, and bold text and cell colours are copied. Up to 10 images at once, each on its own sheet or all on one.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiOcrUrl"
      endpoint="/image/to-excel"
      :max-files="10"
      :option-groups="OPTIONS"
      :accept="['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff']"
      result-extension="xlsx"
      result-label="Excel"
      :action-label="t('Convert to Excel')"
      :preview="false"
      default-file-name="tables.xlsx"
      :busy-label="t('Reading tables…')"
      :busy-hint="t('This takes a few seconds per image, and longer for a full page of Khmer.')"
    />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert an image to Excel') }}</h2>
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

    <RelatedTools :tools="['/pdf/to-excel', '/pdf/bank-statement-to-excel', '/image/extract-text', '/image/crop']" />
  </div>
</template>
