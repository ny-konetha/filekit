<script setup lang="ts">
import { ArrowRight, FileSearch } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { handOff } from '@/lib/fileHandoff'
import { locale, localePath, t } from '@/lib/i18n'
import { findOpenPage } from '@/lib/openPages'

// A kind of file explained (/open/heic): what it is, how to open it on each device,
// a converter and common problems. The content is in lib/openPages.ts.

const route = useRoute()
const page = findOpenPage(String(route.params.type))
if (!page)
  throw createError({ statusCode: 404, statusMessage: 'Page Not Found', fatal: true })

useOpenPageSeo(page)

const updated = new Date(`${page.updated}T12:00:00Z`)
const MAX_FILE_SIZE = 50 * 1024 * 1024 // the tool checks its own limits too
const error = ref<string | null>(null)

// The files open in the tool, already loaded (lib/fileHandoff.ts)
function onSelect(files: File[]) {
  const to = localePath(page!.convert.to)
  handOff(files, to)
  navigateTo(to)
}

const faq = page.problems.map(item => ({ question: t(item.question), answer: t(item.answer) }))
</script>

<template>
  <article v-if="page" class="mx-auto max-w-3xl space-y-10">
    <header class="space-y-3">
      <NuxtLink :to="localePath('/open')" class="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
        <FileSearch class="size-4" />
        {{ t('Open Any File') }}
      </NuxtLink>
      <h1 class="text-3xl font-bold tracking-tight">{{ t(page.title) }}</h1>
      <p class="text-muted-foreground text-lg leading-8">{{ t(page.intro) }}</p>
    </header>

    <Card>
      <CardHeader>
        <CardTitle>{{ t(page.convert.title) }}</CardTitle>
        <CardDescription>{{ t(page.convert.text) }}</CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />
        <FileDropzone
          :accept="page.convert.accept"
          :max-size="MAX_FILE_SIZE"
          :multiple="page.convert.multiple"
          compact
          @select="onSelect([$event])"
          @select-many="onSelect"
          @error="error = $event"
        />
      </CardContent>
    </Card>

    <ProseContent>
      <h2>{{ t(page.aboutHeading) }}</h2>
      <p v-for="paragraph in page.about" :key="paragraph">{{ t(paragraph) }}</p>

      <h2>{{ t(page.devicesHeading) }}</h2>
    </ProseContent>

    <div class="grid gap-4 sm:grid-cols-2">
      <section v-for="device in page.devices" :key="device.device" class="space-y-2 rounded-lg border p-4">
        <h3 class="font-semibold">{{ t(device.device) }}</h3>
        <ul class="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li v-for="step in device.steps" :key="step">{{ t(step) }}</li>
        </ul>
      </section>
    </div>

    <div class="flex flex-wrap gap-2">
      <Button as-child>
        <NuxtLink :to="localePath(page.convert.to)">
          {{ t(page.convert.title) }}
          <ArrowRight />
        </NuxtLink>
      </Button>
      <Button as-child variant="outline">
        <NuxtLink :to="localePath('/open')">
          <FileSearch />
          {{ t('Check another file') }}
        </NuxtLink>
      </Button>
    </div>

    <ToolFaq :items="faq" class="!mt-10" />

    <p class="text-muted-foreground text-sm">
      {{ t('Updated {date}', { date: updated.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) }) }}
    </p>
  </article>
</template>
