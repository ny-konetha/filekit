<script setup lang="ts">
import { BadgeCheck, Gift, MonitorSmartphone, ShieldCheck } from '@lucide/vue'
import { localePath, t } from '@/lib/i18n'
import { navigation } from '@/lib/navigation'
import { SITE_NAME, tools } from '@/lib/tools'

useInfoPageSeo(
  '/about',
  t('About Us'),
  t('Filekit is a free set of online tools for PDF, Word, Excel, PowerPoint and images: no sign-up, no watermarks, and many tools that never upload your files.'),
  'AboutPage',
)

const browserCount = tools.filter(tool => tool.runs === 'browser').length

const PRINCIPLES = [
  {
    icon: Gift,
    title: t('Free, with no catches'),
    text: t('No sign-up, no subscription and no watermarks on your files.'),
  },
  {
    icon: ShieldCheck,
    title: t('Private by design'),
    text: t('Your files are not kept. Tools that need our servers delete them once they are processed; large files pass through temporary storage that is cleared automatically.'),
  },
  {
    icon: MonitorSmartphone,
    title: t('Works anywhere'),
    text: t('Use it in any modern browser on Windows, Mac, Linux, Android or iPhone. Nothing to install.'),
  },
  {
    icon: BadgeCheck,
    title: t('Does one job well'),
    text: t('Each tool is made for one task, with sensible defaults, so you get a good result in a few clicks.'),
  },
]
</script>

<template>
  <article class="mx-auto max-w-3xl space-y-10">
    <header class="space-y-3">
      <h1 class="text-3xl font-bold tracking-tight">{{ t('About {siteName}', { siteName: SITE_NAME }) }}</h1>
      <p class="text-muted-foreground text-lg">
        {{ t('{siteName} is a set of free online tools for everyday work with PDFs, Office files and images.', { siteName: SITE_NAME }) }}
      </p>
    </header>

    <ProseContent>
      <p>
        {{ t('Converting a photo to PDF, getting the text out of a scan, or making a file small enough to email should take seconds. Too often it means installing software, creating an account, or uploading private documents to a site that stamps a watermark on the result. We built {siteName} to make these tasks quick, free and private.', { siteName: SITE_NAME }) }}
      </p>

      <h2>{{ t('How it works') }}</h2>
      <p>
        {{ t('Wherever possible, tools run') }} <strong>{{ t('directly in your browser') }}</strong>{{ t(': {browserCount} of our tools, including image compression, resizing and conversion, never upload your files at all. Tools that need more computing power, like text recognition (OCR) and PDF compression, send your file over an encrypted connection to our servers, where it is processed and then deleted. Read the', { browserCount }) }}
        <NuxtLink :to="localePath('/privacy')">{{ t('Privacy Policy') }}</NuxtLink> {{ t('for the details.') }}
      </p>
    </ProseContent>

    <section class="grid gap-4 sm:grid-cols-2">
      <div v-for="principle in PRINCIPLES" :key="principle.title" class="space-y-2 rounded-xl border p-5">
        <component :is="principle.icon" class="text-primary size-5" />
        <h2 class="font-semibold">{{ principle.title }}</h2>
        <p class="text-muted-foreground text-sm">{{ principle.text }}</p>
      </div>
    </section>

    <section class="space-y-4">
      <h2 class="text-xl font-semibold tracking-tight">{{ t('Our tools') }}</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <div v-for="group in navigation" :key="group.title" class="space-y-2">
          <h3 class="flex items-center gap-2 font-semibold">
            <component :is="group.icon" class="size-4" />
            {{ t(group.title) }}
          </h3>
          <ul class="space-y-1.5 text-sm">
            <li v-for="item in group.items" :key="item.to">
              <NuxtLink :to="localePath(item.to)" class="text-primary font-medium underline-offset-4 hover:underline">
                {{ t(item.title) }}
              </NuxtLink>
              <span class="text-muted-foreground">: {{ t(item.description) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <ProseContent>
      <h2>{{ t('Who runs {siteName}', { siteName: SITE_NAME }) }}</h2>
      <p>
        {{ t('{siteName} is built and run by an independent developer. There is no company behind it and no investors: just someone who wanted these tools to be free, simple and respectful of your files.', { siteName: SITE_NAME }) }}
      </p>

      <h2>{{ t('Get in touch') }}</h2>
      <p>
        {{ t('Found a problem, or missing a tool you need? We read every message:') }}
        <NuxtLink :to="localePath('/contact')">{{ t('contact us') }}</NuxtLink>.
      </p>
    </ProseContent>
  </article>
</template>
