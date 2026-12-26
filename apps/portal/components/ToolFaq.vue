<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { type Faq, toolFaq } from '@/lib/faq'
import { localePath, t } from '@/lib/i18n'

// Questions and answers under a tool (or other page: `items`). They are in the page's
// HTML (closed <details> still count for search engines) and given as FAQPage data too.

const props = defineProps<{ path?: string, items?: Faq[] }>()

const faq = props.items ?? toolFaq(props.path!)

useHead({
  script: [{
    type: 'application/ld+json',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      'mainEntity': faq.map(({ question, answer }) => ({
        '@type': 'Question',
        'name': question,
        'acceptedAnswer': { '@type': 'Answer', 'text': answer },
      })),
    }),
  }],
})
</script>

<template>
  <section aria-labelledby="faq-heading" class="mx-auto mt-20 max-w-3xl">
    <h2 id="faq-heading" class="mb-4 text-xl font-semibold tracking-tight">
      {{ t('Frequently asked questions') }}
    </h2>
    <div class="divide-y border-y">
      <details v-for="item in faq" :key="item.question" class="group">
        <summary
          class="hover:text-primary flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium
            [&::-webkit-details-marker]:hidden"
        >
          {{ item.question }}
          <ChevronDown class="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <p class="text-muted-foreground pb-4 leading-7">
          {{ item.answer }}
          <NuxtLink
            v-if="item.privacy"
            :to="localePath('/privacy')"
            class="text-primary font-medium underline underline-offset-4"
          >
            {{ t('Read the Privacy Policy') }}
          </NuxtLink>
        </p>
      </details>
    </div>
  </section>
</template>
