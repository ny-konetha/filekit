<script setup lang="ts">
import { FileDown } from '@lucide/vue'
import { t } from '@/lib/i18n'

// Compress PDF with "Specific size" chosen, for people searching
// "compress PDF to 100 KB / 200 KB / 1 MB" (upload forms, email limits)
useToolSeo('/pdf/compress-to-size')

const STEPS = [
  { title: t('Choose your PDF'), text: t('Drag it onto the page or pick it from your device, up to 50 MB.') },
  { title: t('Pick the size you need'), text: t('100 KB, 200 KB, 500 KB, 1 MB, 2 MB, or any other size: whatever the upload form or email allows.') },
  { title: t('Download the smaller PDF'), text: t('Images are reduced only as much as needed, so you get the best quality that fits.') },
]

const YOU_GET = [
  t('The best quality that fits: images are reduced step by step, only as far as needed'),
  t('Text stays sharp and selectable, because only images are reduced'),
  t('A clear answer if the size can\'t be reached, with the smallest version this PDF allows'),
  t('Any size from 10 KB to 50 MB'),
]

const TIPS = [
  t('Small sizes such as 100 KB suit one or two scanned pages, or a PDF that is mostly text; long scans can\'t shrink that far and stay readable'),
  t('Too big? Remove the pages the form doesn\'t need with Delete PDF Pages, or split the PDF and upload the parts'),
  t('Scanning on paper? Scan at 150–200 DPI in grayscale: the file starts much smaller'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileDown class="size-7" />
        {{ t('Compress PDF to a Specific Size') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Compress a PDF to 100 KB, 200 KB, 500 KB, 1 MB or any size an upload form or email asks for, online and for free. Images are reduced only as much as needed, so it keeps the best quality that fits.') }}
      </p>
    </header>

    <CompressPdfTool size-first />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to compress a PDF to a specific size') }}</h2>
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

    <RelatedTools :tools="['/pdf/compress', '/pdf/delete-pages', '/pdf/split', '/image/compress']" />
  </div>
</template>
