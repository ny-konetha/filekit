<script setup lang="ts">
import { FileQuestion } from '@lucide/vue'
import { localePath, t } from '@/lib/i18n'
import { findOpenPage } from '@/lib/openPages'

// Links to the Open Any File pages about the files a tool takes (lib/openPages.ts)

const props = defineProps<{ slugs: string[] }>()

const pages = props.slugs.map((slug) => {
  const page = findOpenPage(slug)
  if (!page)
    throw new Error(`No page /open/${slug}: add it to lib/openPages.ts`)
  return page
})
</script>

<template>
  <section aria-labelledby="about-files-heading" class="mx-auto mt-16 max-w-3xl">
    <h2 id="about-files-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('About these files') }}</h2>
    <ul class="grid gap-2 sm:grid-cols-2">
      <li v-for="page in pages" :key="page.slug">
        <NuxtLink :to="localePath(`/open/${page.slug}`)" class="hover:text-primary inline-flex items-center gap-2 text-sm underline-offset-4 hover:underline">
          <FileQuestion class="text-muted-foreground size-4 shrink-0" />
          {{ t(page.aboutHeading) }}
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
