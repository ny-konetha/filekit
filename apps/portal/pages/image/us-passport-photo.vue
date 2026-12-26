<script setup lang="ts">
import { UserRound } from '@lucide/vue'
import { t } from '@/lib/i18n'
import { findSpec } from '@/lib/passportPhoto'

// Passport Photo Maker with the US size only, for people searching "2x2 passport photo"
useToolSeo('/image/us-passport-photo')

const spec = findSpec('us')

const STEPS = [
  { title: t('Take the photo'), text: t('Stand in front of a plain white or off-white wall in even light, and have someone take the photo from about 1.5 m (5 ft) away.') },
  { title: t('Add it'), text: t('Your face is found and the photo cropped to 2 × 2 inches, with your head the official size.') },
  { title: t('Check the guides'), text: t('The top of your head goes on the upper line and your chin inside the band. Drag the photo or use the sliders if it needs a nudge.') },
  { title: t('Download'), text: t('Upload the photo in an online renewal, or order the print sheet as a 4 × 6 in print at a pharmacy.') },
]

const RULES = [
  t('2 × 2 inches, with the head 1 to 1 3/8 inches from the chin to the top of the hair'),
  t('In color, and taken in the last 6 months'),
  t('A plain white or off-white background, with no shadows'),
  t('No glasses; a neutral expression or a natural smile, with both eyes open'),
  t('Taken by someone else, with no filters or edits'),
]

const TIPS = [
  t('Light from the front, such as a window facing you, avoids shadows on your face and the wall'),
  t('Hold the phone at eye level, and leave space above your head and around your shoulders'),
  t('Take off hats. Head coverings worn for religious or medical reasons can stay on with a signed statement, as long as your whole face shows'),
  t('Taken on an iPhone? HEIC photos work here directly'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <UserRound class="size-7" />
        {{ t('US Passport Photo') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make a 2x2 inch US passport photo at home, for free. Add a photo of you against a plain white or off-white wall: it\'s cropped with your head the official size, and nothing else is changed. Upload it for an online renewal, or print it at a pharmacy.') }}
      </p>
    </header>

    <PassportPhotoTool spec="us" only />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to make a 2x2 passport photo') }}</h2>
      <ol class="grid gap-6 sm:grid-cols-2">
        <li v-for="(step, index) in STEPS" :key="step.title" class="space-y-1">
          <h3 class="font-medium">{{ index + 1 }}. {{ step.title }}</h3>
          <p class="text-muted-foreground text-sm leading-6">{{ step.text }}</p>
        </li>
      </ol>
    </section>

    <section aria-labelledby="rules-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="rules-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('US passport photo requirements') }}</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <div class="space-y-2">
          <h3 class="font-medium">{{ t('The rules') }}</h3>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in RULES" :key="item">{{ item }}</li>
          </ul>
          <p class="text-sm">
            <a :href="spec.source" target="_blank" rel="noopener" class="underline underline-offset-2">{{ t('Read the official rules') }}</a>
          </p>
        </div>
        <div class="space-y-2">
          <h3 class="font-medium">{{ t('Tips for a photo that passes') }}</h3>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in TIPS" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
      <p class="text-muted-foreground mt-6 rounded-lg border p-4 text-sm leading-6">
        {{ t('The tool gets the size and position right, but it can\'t see everything an official checks, such as shadows, glare or whether the photo is recent. Compare your photo with your country\'s official rules before you apply.') }}
      </p>
    </section>

    <RelatedTools :tools="['/image/passport-photo', '/image/australian-passport-photo', '/image/heic-to-jpg', '/image/compress']" />
  </div>
</template>
