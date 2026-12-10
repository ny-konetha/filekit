<script setup lang="ts">
import { BadgeCheck, Gift, MonitorSmartphone, ShieldCheck } from '@lucide/vue'
import { navigation } from '@/lib/navigation'
import { SITE_NAME, tools } from '@/lib/tools'

useInfoPageSeo(
  '/about',
  'About Us',
  'Filekit is a free set of online tools for images and PDFs: no sign-up, no watermarks, and many tools that work entirely in your browser.',
  'AboutPage',
)

const browserCount = tools.filter(tool => tool.runs === 'browser').length

const PRINCIPLES = [
  {
    icon: Gift,
    title: 'Free, with no catches',
    text: 'No sign-up, no subscription and no watermarks on your files.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by design',
    text: 'Files are never stored. Tools that need our servers process files in memory and discard them right away.',
  },
  {
    icon: MonitorSmartphone,
    title: 'Works anywhere',
    text: 'Use it in any modern browser on Windows, Mac, Linux, Android or iPhone. Nothing to install.',
  },
  {
    icon: BadgeCheck,
    title: 'Does one job well',
    text: 'Each tool is made for one task, with sensible defaults, so you get a good result in a few clicks.',
  },
]
</script>

<template>
  <article class="mx-auto max-w-3xl space-y-10">
    <header class="space-y-3">
      <h1 class="text-3xl font-bold tracking-tight">About {{ SITE_NAME }}</h1>
      <p class="text-muted-foreground text-lg">
        {{ SITE_NAME }} is a set of free online tools for everyday work with images and PDFs.
      </p>
    </header>

    <ProseContent>
      <p>
        Converting a photo to PDF, getting the text out of a scan, or making a file small enough to email should take
        seconds. Too often it means installing software, creating an account, or uploading private documents to a site
        that stamps a watermark on the result. We built {{ SITE_NAME }} to make these tasks quick, free and private.
      </p>

      <h2>How it works</h2>
      <p>
        Wherever possible, tools run <strong>directly in your browser</strong>: {{ browserCount }} of our tools, including
        image compression, resizing and conversion, never upload your files at all. Tools that need more computing
        power, like text recognition (OCR) and PDF compression, send your file over an encrypted connection to our
        servers. There it is processed in memory and discarded as soon as the result is sent back. Read the
        <NuxtLink to="/privacy">Privacy Policy</NuxtLink> for the details.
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
      <h2 class="text-xl font-semibold tracking-tight">Our tools</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <div v-for="group in navigation" :key="group.title" class="space-y-2">
          <h3 class="flex items-center gap-2 font-semibold">
            <component :is="group.icon" class="size-4" />
            {{ group.title }}
          </h3>
          <ul class="space-y-1.5 text-sm">
            <li v-for="item in group.items" :key="item.to">
              <NuxtLink :to="item.to" class="text-primary font-medium underline-offset-4 hover:underline">
                {{ item.title }}
              </NuxtLink>
              <span class="text-muted-foreground">: {{ item.description }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <ProseContent>
      <h2>Get in touch</h2>
      <p>
        Found a problem, or missing a tool you need? We read every message:
        <NuxtLink to="/contact">contact us</NuxtLink>.
      </p>
    </ProseContent>
  </article>
</template>
