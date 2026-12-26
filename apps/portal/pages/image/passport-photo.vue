<script setup lang="ts">
import { UserRound } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/passport-photo')

const STEPS = [
  { title: t('Take the photo'), text: t('Stand in front of a plain white or off-white wall in even light, and have someone take the photo from about 1.5 m (5 ft) away.') },
  { title: t('Add it and choose your country'), text: t('Your face is found and the photo cropped so your head is the official size.') },
  { title: t('Check the guides'), text: t('The top of your head goes on the upper line and your chin inside the band. Drag the photo or use the sliders if it needs a nudge.') },
  { title: t('Download'), text: t('Get the photo for an online application, or a print sheet to order from a pharmacy or photo lab.') },
]

const SIZES = [
  { country: t('United States'), photo: t('2 × 2 in (51 × 51 mm)'), head: t('1 to 1 3/8 in (25–35 mm)'), sheet: t('2 copies on a 4 × 6 in print') },
  { country: t('Australia'), photo: t('35 × 45 mm'), head: t('32–36 mm'), sheet: t('6 copies on a 10 × 15 cm print') },
]

const YOU_GET = [
  t('A JPG at the official size, 600 DPI, ready for an online application'),
  t('A print sheet with cut lines, to print at a pharmacy or photo lab'),
  t('Your photo exactly as you took it: only cropped and scaled, nothing painted in or removed'),
  t('Privacy: the photo is made in your browser; only a reduced copy is sent, to find your face, and deleted straight away'),
]

const TIPS = [
  t('Face the camera straight on, with your eyes open and a neutral expression or a natural smile'),
  t('Take off glasses and hats. Head coverings worn for religious or medical reasons can usually stay on, as long as your whole face shows'),
  t('Light from the front, such as a window facing you, avoids shadows on your face and the wall'),
  t('Hold the phone at eye level, and leave space above your head and around your shoulders'),
  t('Taken on an iPhone? HEIC photos work here directly'),
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <UserRound class="size-7" />
        {{ t('Passport Photo Maker') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make a passport photo from a photo of you against a plain light wall, for free. Choose your country: the photo is cropped so your head is the official size, and nothing else is changed. Then download it for an online application.') }}
      </p>
    </header>

    <PassportPhotoTool />

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How to make a passport photo at home') }}</h2>
      <ol class="grid gap-6 sm:grid-cols-2">
        <li v-for="(step, index) in STEPS" :key="step.title" class="space-y-1">
          <h3 class="font-medium">{{ index + 1 }}. {{ step.title }}</h3>
          <p class="text-muted-foreground text-sm leading-6">{{ step.text }}</p>
        </li>
      </ol>
    </section>

    <section aria-labelledby="sizes-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="sizes-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('Passport photo sizes') }}</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('Country') }}</th>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('Photo') }}</th>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('Head, chin to top of hair') }}</th>
              <th scope="col" class="py-2 font-medium">{{ t('Print sheet') }}</th>
            </tr>
          </thead>
          <tbody class="text-muted-foreground">
            <tr v-for="row in SIZES" :key="row.country" class="border-b last:border-0">
              <th scope="row" class="text-foreground py-2 pr-4 font-medium">{{ row.country }}</th>
              <td class="py-2 pr-4">{{ row.photo }}</td>
              <td class="py-2 pr-4">{{ row.head }}</td>
              <td class="py-2">{{ row.sheet }}</td>
            </tr>
          </tbody>
        </table>
      </div>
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

    <RelatedTools :tools="['/image/us-passport-photo', '/image/australian-passport-photo', '/image/heic-to-jpg', '/image/compress']" />
  </div>
</template>
