<script setup lang="ts">
import type { Component } from 'vue'
import {
  AppWindow,
  ArrowRight,
  CircleAlert,
  Download,
  File as FileIcon,
  FileArchive,
  FileImage,
  FileQuestion,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FileType,
  Film,
  Mail,
  Presentation,
  RotateCcw,
  ShieldCheck,
} from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { applePreview } from '@/lib/applePreview'
import { type Detection, detectFile, KIND_EXTENSIONS } from '@/lib/fileDetect'
import { asDetected, handOff } from '@/lib/fileHandoff'
import { correctedName, KIND_INFO, type KindGroup } from '@/lib/fileKinds'
import { openPageFor, openPages } from '@/lib/openPages'
import { localePath, t } from '@/lib/i18n'
import { formatSize } from '@/lib/imageProcess'
import { findTool } from '@/lib/tools'

// Open Any File: what a file really is, found in the browser from its first bytes,
// explained in plain words, with what to do next. Nothing is uploaded.

usePageSeo({
  path: '/open',
  title: t('Open Any File: Find Out What a File Is and How to Open It'),
  description: t('Can\'t open a file? Drop it here to find out what it really is, even with a wrong or missing extension, and how to open or convert it. Free, and nothing is uploaded.'),
})

const MAX_FILE_SIZE = 10 * 1024 * 1024 * 1024 // only small pieces are read, so size hardly matters

const GROUP_ICONS: Record<KindGroup, Component> = {
  image: FileImage,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  email: Mail,
  archive: FileArchive,
  media: Film,
  program: AppWindow,
  text: FileType,
  unknown: FileQuestion,
}

const file = ref<File | null>(null)
const found = ref<Detection | null>(null)
const working = ref(false)
const error = ref<string | null>(null)
const preview = ref<string | null>(null)
let selection = 0

const info = computed(() => found.value && KIND_INFO[found.value.kind])
const morePage = computed(() => found.value && openPageFor(found.value))
const rightExtension = computed(() => found.value && KIND_EXTENSIONS[found.value.kind][0])
// Saving with the right extension helps unless the kind has none, or the file can't be told
// (and RAW files: each camera maker has its own extension)
const canRename = computed(() => !!found.value && !!rightExtension.value && !found.value.extensionMatches && !['protected-office', 'raw'].includes(found.value.kind))

async function onSelect(selected: File) {
  reset()
  const id = ++selection
  file.value = selected
  working.value = true
  try {
    const detection = await detectFile(selected)
    if (id !== selection)
      return
    found.value = detection
    if (KIND_INFO[detection.kind].preview) {
      const picture = await applePreview(selected)
      if (id === selection && picture)
        preview.value = URL.createObjectURL(picture)
    }
  }
  catch {
    if (id === selection)
      error.value = t('This file couldn\'t be read. Try again, or pick it from another folder.')
  }
  finally {
    if (id === selection)
      working.value = false
  }
}

// The tool's page opens with this file already in it (named right, if it wasn't)
function sendTo(to: string) {
  if (file.value && found.value)
    handOff(asDetected(file.value, found.value), localePath(to))
}

function saveRenamed() {
  if (!file.value || !found.value || !rightExtension.value)
    return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file.value)
  link.download = correctedName(file.value.name, found.value.extension, rightExtension.value)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

function reset() {
  selection++
  if (preview.value)
    URL.revokeObjectURL(preview.value)
  preview.value = null
  file.value = null
  found.value = null
  error.value = null
  working.value = false
}

onBeforeUnmount(reset)

const STEPS = [
  { title: t('Drop the file'), text: t('Any file, of any size. It stays on your device: only its first few bytes are read, in your browser.') },
  { title: t('See what it really is'), text: t('The file\'s contents are checked, not just its name, so a wrong or missing extension doesn\'t matter.') },
  { title: t('Open or convert it'), text: t('Get the app that opens it, a Filekit tool that converts it, or a copy saved with the right extension.') },
]

const RECOGNISED = [
  { title: t('Photos and pictures'), items: t('JPG, PNG, HEIC (iPhone, Samsung and other phones), WebP, AVIF, GIF, BMP, TIFF, camera RAW (Fujifilm, Canon, Nikon, Sony and more)') },
  { title: t('Documents'), items: t('PDF, Word, Apple Pages, OpenDocument, RTF, XPS, EPUB e-books') },
  { title: t('Spreadsheets and slides'), items: t('Excel, PowerPoint, Apple Numbers and Keynote, OpenDocument') },
  { title: t('Email'), items: t('winmail.dat, Outlook messages (MSG), saved emails (EML)') },
  { title: t('Archives and programs'), items: t('ZIP, RAR, 7-Zip, Windows programs') },
  { title: t('Video, audio and text'), items: t('MP4, MOV, MP3, plain text') },
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FileSearch class="size-7" />
        {{ t('Open Any File') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Can\'t open a file? Drop it here to find out what it really is, even if its name is wrong or has no extension, and how to open or convert it. It\'s free, and your file is never uploaded.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!found">
      <FileDropzone
        :accept="['*']"
        :max-size="MAX_FILE_SIZE"
        :hint="t('Any kind of file')"
        :disabled="working"
        @select="onSelect"
        @error="error = $event"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-center text-sm">
        <ShieldCheck class="size-4 shrink-0" />
        {{ t('Your file is checked in your browser and never leaves your device.') }}
      </p>
    </template>

    <Card v-else-if="info && file">
      <CardHeader>
        <p class="text-muted-foreground flex items-center gap-1.5 text-sm">
          <FileIcon class="size-4 shrink-0" />
          <span class="break-all">{{ file.name }}</span>
          <span class="shrink-0">· {{ formatSize(file.size) }}</span>
        </p>
        <CardTitle class="flex items-center gap-2 pt-2 text-2xl">
          <component :is="GROUP_ICONS[info.group]" class="size-6 shrink-0" />
          {{ t(info.name) }}
        </CardTitle>
        <CardDescription class="text-base">
          {{ t(info.about) }}
        </CardDescription>
      </CardHeader>

      <CardContent class="space-y-6">
        <div v-if="found && (!found.sure || canRename)" class="bg-muted/50 space-y-3 rounded-lg border p-4 text-sm">
          <p v-if="!found.sure" class="flex items-start gap-1.5">
            <CircleAlert class="mt-0.5 size-4 shrink-0" />
            {{ t('Pages documents and Numbers spreadsheets look alike inside, so this is our best guess from what\'s in it.') }}
          </p>
          <template v-if="canRename && rightExtension">
            <p class="flex items-start gap-1.5">
              <CircleAlert class="mt-0.5 size-4 shrink-0" />
              <span v-if="found.extension">{{ t('Its name ends in .{wrong}, but that\'s not what it is, so your device may open it with the wrong app. It should end in .{right}.', { wrong: found.extension, right: rightExtension }) }}</span>
              <span v-else>{{ t('Its name has no extension, so your device doesn\'t know which app to open it with. It should end in .{right}.', { right: rightExtension }) }}</span>
            </p>
            <Button variant="outline" size="sm" @click="saveRenamed">
              <Download />
              {{ t('Save a copy as .{right}', { right: rightExtension }) }}
            </Button>
          </template>
        </div>

        <figure v-if="preview" class="space-y-2">
          <img :src="preview" :alt="t('The first page, as saved in the file')" class="mx-auto max-h-96 rounded border shadow-sm">
          <figcaption class="text-muted-foreground text-center text-xs">
            {{ t('The first page, as saved in the file. To see every page, open it in the app or at icloud.com.') }}
          </figcaption>
        </figure>

        <div v-if="info.tools.length" class="space-y-2">
          <h2 class="font-semibold">{{ t('Convert or edit it with Filekit') }}</h2>
          <p class="text-muted-foreground text-sm">{{ t('The tool opens with your file already in it.') }}</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <Button v-for="to in info.tools" :key="to" as-child variant="outline" class="h-auto justify-between whitespace-normal py-2 text-left">
              <NuxtLink :to="localePath(to)" @click="sendTo(to)">
                <span>{{ t(findTool(to).title) }}</span>
                <ArrowRight class="shrink-0" />
              </NuxtLink>
            </Button>
          </div>
        </div>

        <div class="space-y-2">
          <h2 class="font-semibold">{{ t('How to open it') }}</h2>
          <ul class="text-muted-foreground list-disc space-y-1 pl-5 text-sm leading-6">
            <li v-for="item in info.advice" :key="item">{{ t(item) }}</li>
          </ul>
          <NuxtLink v-if="morePage" :to="localePath(`/open/${morePage.slug}`)" class="text-primary inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4">
            {{ t(morePage.title) }}
            <ArrowRight class="size-4" />
          </NuxtLink>
        </div>

        <Button variant="ghost" @click="reset">
          <RotateCcw />
          {{ t('Check another file') }}
        </Button>
      </CardContent>
    </Card>

    <section aria-labelledby="steps-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="steps-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('How it works') }}</h2>
      <ol class="grid gap-6 sm:grid-cols-3">
        <li v-for="(step, index) in STEPS" :key="step.title" class="space-y-1">
          <h3 class="font-medium">{{ index + 1 }}. {{ step.title }}</h3>
          <p class="text-muted-foreground text-sm leading-6">{{ step.text }}</p>
        </li>
      </ol>
    </section>

    <section aria-labelledby="explained-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="explained-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('File types explained') }}</h2>
      <ul class="grid gap-2 sm:grid-cols-2">
        <li v-for="item in openPages" :key="item.slug">
          <NuxtLink :to="localePath(`/open/${item.slug}`)" class="hover:bg-accent flex items-center justify-between gap-2 rounded-lg border p-3 text-sm font-medium">
            {{ t(item.title) }}
            <ArrowRight class="text-muted-foreground size-4 shrink-0" />
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section aria-labelledby="kinds-heading" class="mx-auto mt-16 max-w-3xl">
      <h2 id="kinds-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('Files it recognises') }}</h2>
      <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div v-for="group in RECOGNISED" :key="group.title">
          <dt class="font-medium">{{ group.title }}</dt>
          <dd class="text-muted-foreground text-sm leading-6">{{ group.items }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>
