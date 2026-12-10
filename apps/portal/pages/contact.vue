<script setup lang="ts">
import { Bug, Lightbulb, Mail, MessageSquare } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { SITE_EMAIL, SITE_NAME } from '@/lib/tools'

useInfoPageSeo(
  '/contact',
  'Contact Us',
  'Contact Filekit to report a problem, suggest a new tool, or ask a question about privacy or the service.',
  'ContactPage',
)

const TOPICS = [
  {
    icon: Bug,
    title: 'Report a problem',
    text: 'Tell us which tool you used, what you expected and what happened instead, and your browser and device. Please don\'t attach confidential files.',
    subject: 'Problem report',
  },
  {
    icon: Lightbulb,
    title: 'Suggest a tool',
    text: 'Missing something? Tell us what you\'re trying to do. Many of our tools started as suggestions.',
    subject: 'Tool suggestion',
  },
  {
    icon: MessageSquare,
    title: 'Privacy and other questions',
    text: 'Questions about how we handle your files, partnerships, or anything else.',
    subject: 'Question',
  },
]

function mailto(subject: string) {
  return `mailto:${SITE_EMAIL}?subject=${encodeURIComponent(`${SITE_NAME}: ${subject}`)}`
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-10">
    <header class="space-y-3">
      <h1 class="text-3xl font-bold tracking-tight">Contact us</h1>
      <p class="text-muted-foreground text-lg">
        Questions, problems or ideas? Email us and we'll get back to you.
      </p>
    </header>

    <section class="flex flex-col items-start gap-4 rounded-xl border p-6 sm:flex-row sm:items-center sm:justify-between">
      <div class="space-y-1">
        <p class="text-muted-foreground text-sm">Email</p>
        <a :href="`mailto:${SITE_EMAIL}`" class="text-lg font-semibold underline-offset-4 hover:underline">{{ SITE_EMAIL }}</a>
      </div>
      <Button as-child>
        <a :href="mailto('Hello')">
          <Mail />
          Send an email
        </a>
      </Button>
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <a
        v-for="topic in TOPICS"
        :key="topic.title"
        :href="mailto(topic.subject)"
        class="hover:border-primary/40 space-y-2 rounded-xl border p-5 transition-colors"
      >
        <component :is="topic.icon" class="text-primary size-5" />
        <h2 class="font-semibold">{{ topic.title }}</h2>
        <p class="text-muted-foreground text-sm">{{ topic.text }}</p>
      </a>
    </section>

    <p class="text-muted-foreground text-sm">
      {{ SITE_NAME }} never stores your files, so we can't recover a file you processed earlier. See the
      <NuxtLink to="/privacy" class="text-primary font-medium underline underline-offset-4">Privacy Policy</NuxtLink>
      for how your files are handled.
    </p>
  </div>
</template>
