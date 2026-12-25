<script setup lang="ts">
import { FileImage } from '@lucide/vue'
import { t } from '@/lib/i18n'

// The same converter as PDF to Images, always JPG, for people searching "PDF to JPG"
useToolSeo('/pdf/to-jpg')

const STEPS = [
  { title: t('Choose your PDF'), text: t('Drag it onto the page or pick it from your device, up to 200 MB. Nothing is uploaded: the pages become images on your own device.') },
  { title: t('Pick the pages and resolution'), text: t('Convert every page, or only some, such as 1-3, 5. Standard (150 DPI) is clear on screen; choose High (300 DPI) for printing.') },
  { title: t('Download the JPGs'), text: t('Save each page on its own, or all of them at once in a ZIP file.') },
]

const YOU_GET = [
  t('One JPG for each page, named after your PDF and the page number'),
  t('Up to 100 pages at a time, at 72, 150 or 300 DPI'),
  t('Text, tables, photos and drawings, exactly as they look in the PDF'),
  t('Privacy: your PDF stays on your device and is never uploaded'),
]

const TIPS = [
  t('For sharp text and line drawings, PNG is lossless: choose it in PDF to Images'),
  t('Need the text itself, not a picture of it? Use PDF to Word or Extract Text from PDF'),
  t('JPGs too big for an upload form: make them smaller with Compress Images'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileImage class="size-7" />
        {{ t('PDF to JPG') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert PDF pages to JPG images online, for free. Save every page, or just the ones you choose, as a sharp JPG at the resolution you need. It all happens in your browser, so your PDF is never uploaded.') }}
      </p>
    </header>

    <PdfToImagesTool jpg-only />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert PDF to JPG') }}</h2>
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

    <RelatedTools :tools="['/pdf/to-images', '/image/jpg-to-pdf', '/image/compress', '/pdf/to-word']" />
  </div>
</template>
