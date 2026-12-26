<script setup lang="ts">
import { Smartphone } from '@lucide/vue'
import { t } from '@/lib/i18n'
import { processImage } from '@/lib/imageProcess'

// Convert Images, always to JPG, for people searching "HEIC to JPG"
useToolSeo('/image/heic-to-jpg')

const quality = ref(90)

const process = computed(() => {
  const options = { type: 'image/jpeg' as const, quality: quality.value / 100 }
  return (file: File) => processImage(file, options)
})

const STEPS = [
  { title: t('Add your HEIC photos'), text: t('Drag them onto the page or pick them from your device: up to 50 at a time, 50 MB each.') },
  { title: t('Choose the quality'), text: t('90 suits most photos. Lower it for smaller files, for email or upload forms.') },
  { title: t('Download the JPGs'), text: t('Save each photo on its own, or all of them at once in a ZIP file.') },
]

const YOU_GET = [
  t('JPGs that open everywhere: Windows, Android, older phones, email and websites'),
  t('Photos the right way up, at their full size'),
  t('Location and camera details removed, so your photos are safer to share'),
  t('Privacy: your photos are converted on your device and never uploaded'),
]

const TIPS = [
  t('To make your iPhone save new photos as JPG, go to Settings › Camera › Formats and choose Most Compatible'),
  t('On a Samsung Galaxy phone, turn off High efficiency pictures in the Camera app\'s settings to save new photos as JPG'),
  t('Want your photos in one PDF? Convert them here, then use JPG to PDF'),
  t('Need smaller photos? Use Compress Images or Resize Images'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Smartphone class="size-7" />
        {{ t('HEIC to JPG') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Convert HEIC photos from an iPhone or Samsung phone to JPG online, for free. Turn many photos at once into JPGs that open everywhere: on Windows, Android and any website. It all happens in your browser, so your photos are never uploaded.') }}
      </p>
    </header>

    <ImageBrowserTool :process="process" :action-label="t('Convert to JPG')" zip-name="photos-jpg.zip">
      <template #default="{ disabled }">
        <QualityField v-model="quality" :disabled="disabled" />
      </template>
    </ImageBrowserTool>

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to convert HEIC to JPG') }}</h2>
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

    <AboutFileTypes :slugs="['heic']" />

    <RelatedTools :tools="['/image/jpg-to-pdf', '/image/compress', '/image/resize', '/image/convert']" />
  </div>
</template>
