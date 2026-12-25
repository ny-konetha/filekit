<script setup lang="ts">
import { Images } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

// The same converter as Image to PDF, for people searching "JPG to PDF"
useToolSeo('/image/jpg-to-pdf')

const config = useRuntimeConfig()

const OPTIONS: OptionGroup[] = [
  {
    name: 'page_size',
    label: t('Page size'),
    options: [
      { value: 'fit', label: t('Fit to image'), hint: t('Each page is the size of its image') },
      { value: 'a4', label: 'A4', hint: t('210 × 297 mm with a margin') },
      { value: 'letter', label: t('Letter'), hint: t('8.5 × 11 in with a margin') },
    ],
  },
]

const STEPS = [
  { title: t('Choose your JPGs'), text: t('Drag them onto the page or pick them from your device: one photo, or up to 30 in one PDF. PNG and other images work too.') },
  { title: t('Put them in order'), text: t('Each photo becomes one page, in the order shown: move them with the arrows. Choose a page size: the size of each photo, A4 or Letter.') },
  { title: t('Download the PDF'), text: t('Press "Create PDF" and download one PDF with all your photos, ready to email, upload or print.') },
]

const YOU_GET = [
  t('Photos keep their full quality: JPGs go into the PDF as they are, without being compressed again'),
  t('Photos taken sideways on a phone come out the right way up'),
  t('Photos of documents, receipts and forms, scans and screenshots'),
  t('A4 and Letter pages with a margin, ready to print'),
]

const TIPS = [
  t('iPhone photos in HEIC format: turn them into JPGs first with HEIC to JPG, right in your browser'),
  t('A PDF too big to email or upload: make it smaller with Compress PDF'),
  t('Text in a scan that you want to select and search: use Image to Text PDF instead'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Images class="size-7" />
        {{ t('JPG to PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert JPG photos to PDF online, for free. Combine several JPGs into one PDF, one page per photo, in the order you choose. Photos keep their full quality, and there is no sign-up and no watermark.') }}
      </p>
    </header>

    <FileBatchTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/image/to-pdf"
      :option-groups="OPTIONS"
      :max-files="30"
      :hint="t('JPG, PNG and other images · up to 30, 50 MB in total')"
    />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert JPG to PDF') }}</h2>
      <ol class="grid gap-6 sm:grid-cols-3">
        <li v-for="(step, index) in STEPS" :key="step.title" class="space-y-1">
          <h3 class="font-medium">{{ index + 1 }}. {{ step.title }}</h3>
          <p class="text-muted-foreground text-sm leading-6">{{ step.text }}</p>
        </li>
      </ol>
    </section>

    <section aria-labelledby="expect-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="expect-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('Good to know') }}</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <div class="space-y-2">
          <h3 class="font-medium">{{ t('What you get') }}</h3>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in YOU_GET" :key="item">{{ item }}</li>
          </ul>
        </div>
        <div class="space-y-2">
          <h3 class="font-medium">{{ t('Tips') }}</h3>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in TIPS" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
    </section>

    <RelatedTools :tools="['/image/heic-to-jpg', '/pdf/compress', '/image/to-text-pdf', '/pdf/merge']" />
  </div>
</template>
