<script setup lang="ts">
import { ArrowRight, CircleAlert, Download, FileArchive, FileText, Mail, Paperclip, RotateCcw, ShieldCheck } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { handOff } from '@/lib/fileHandoff'
import { localePath, t } from '@/lib/i18n'
import { formatSize } from '@/lib/imageProcess'
import { readTnef, type TnefMessage, TnefError } from '@/lib/tnef'
import { downloadZip } from '@/lib/zip'

useToolSeo('/office/winmail-dat-opener')

const MAX_FILE_SIZE = 500 * 1024 * 1024

const file = ref<File | null>(null)
const message = ref<TnefMessage | null>(null)
const error = ref<string | null>(null)
const working = ref(false)
// Not a winmail.dat file: Open Any File can say what it is
const notTnef = ref(false)

async function onSelect(selected: File) {
  reset()
  file.value = selected
  working.value = true
  try {
    message.value = readTnef(new Uint8Array(await selected.arrayBuffer()))
  }
  catch (e) {
    notTnef.value = e instanceof TnefError
    error.value = notTnef.value
      ? t('This isn\'t a winmail.dat file.')
      : t('This file couldn\'t be read. Try again, or pick it from another folder.')
    file.value = null
  }
  finally {
    working.value = false
  }
}

function reset() {
  file.value = null
  message.value = null
  error.value = null
  notTnef.value = false
}

// Saved as plain bytes, so the browser never opens an attachment itself
function save(name: string, data: Uint8Array) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/octet-stream' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

function saveAll() {
  if (!message.value)
    return
  const files = message.value.attachments.map(a => ({ name: a.name, blob: new Blob([a.data as BlobPart]) }))
  downloadZip(files, 'attachments.zip')
}

const text = computed(() => message.value?.text?.trim())

function saveText() {
  if (text.value)
    save('message.txt', new TextEncoder().encode(text.value))
}

// The message as RTF opens in Pages, ODT & RTF to PDF, already loaded
async function rtfToPdf() {
  if (!message.value?.rtf)
    return
  const to = localePath('/pdf/from-document')
  handOff(new File([message.value.rtf as BlobPart], 'message.rtf', { type: 'application/rtf' }), to)
  await navigateTo(to)
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Office') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Mail class="size-7" />
        {{ t('Winmail.dat Opener') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Got an email with a winmail.dat or ATT00001.dat file instead of the attachments you expected? Drop it here to get the files inside, and the message text, with nothing to install.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />
    <p v-if="error && notTnef" class="text-sm">
      <NuxtLink :to="localePath('/open')" class="inline-flex items-center gap-1 font-medium underline underline-offset-4">
        {{ t('Find out what it is with Open Any File') }}
        <ArrowRight class="size-4" />
      </NuxtLink>
    </p>

    <template v-if="!message">
      <FileDropzone
        :accept="['*']"
        :max-size="MAX_FILE_SIZE"
        :hint="t('winmail.dat or ATT00001.dat · up to 500 MB')"
        :disabled="working"
        @select="onSelect"
        @error="error = $event"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-center text-sm">
        <ShieldCheck class="size-4 shrink-0" />
        {{ t('The file is read in your browser: the email never leaves your device.') }}
      </p>
    </template>

    <Card v-else-if="file">
      <CardHeader>
        <p class="text-muted-foreground flex items-center gap-1.5 text-sm">
          <Mail class="size-4 shrink-0" />
          <span class="break-all">{{ file.name }}</span>
          <span class="shrink-0">· {{ formatSize(file.size) }}</span>
        </p>
        <CardTitle class="pt-2 text-2xl break-words">
          {{ message.subject || t('(no subject)') }}
        </CardTitle>
        <CardDescription class="text-base">
          {{ message.attachments.length === 1 ? t('1 attachment') : t('{count} attachments', { count: message.attachments.length }) }}
        </CardDescription>
      </CardHeader>

      <CardContent class="space-y-6">
        <p v-if="message.damaged" class="bg-muted/50 flex items-start gap-1.5 rounded-lg border p-4 text-sm">
          <CircleAlert class="mt-0.5 size-4 shrink-0" />
          {{ t('Part of this file is damaged or missing. Everything that could be read is below.') }}
        </p>

        <div v-if="message.attachments.length" class="space-y-2">
          <h2 class="font-semibold">{{ t('Attachments') }}</h2>
          <ul class="divide-y rounded-lg border">
            <li v-for="(attachment, index) in message.attachments" :key="index" class="flex items-center gap-3 p-3">
              <Paperclip class="text-muted-foreground size-4 shrink-0" />
              <span class="min-w-0 flex-1 break-all text-sm">{{ attachment.name }}</span>
              <span class="text-muted-foreground shrink-0 text-sm">{{ formatSize(attachment.data.length) }}</span>
              <Button variant="outline" size="sm" :aria-label="t('Download {name}', { name: attachment.name })" @click="save(attachment.name, attachment.data)">
                <Download />
                <span class="hidden sm:inline">{{ t('Download') }}</span>
              </Button>
            </li>
          </ul>
          <Button v-if="message.attachments.length > 1" @click="saveAll">
            <FileArchive />
            {{ t('Download all (ZIP)') }}
          </Button>
        </div>
        <p v-else class="text-muted-foreground text-sm">
          {{ t('There are no attachments in this file: it only holds the message and its formatting.') }}
        </p>

        <div v-if="text || message.html || message.rtf" class="space-y-2">
          <h2 class="font-semibold">{{ t('Message text') }}</h2>
          <pre v-if="text" class="bg-muted/30 max-h-80 overflow-auto rounded-lg border p-3 font-sans text-sm whitespace-pre-wrap">{{ text }}</pre>
          <div class="flex flex-wrap gap-2">
            <Button v-if="text" variant="outline" size="sm" @click="saveText">
              <FileText />
              {{ t('Download as text') }}
            </Button>
            <Button v-if="message.html" variant="outline" size="sm" @click="save('message.html', message.html)">
              <Download />
              {{ t('Download as HTML') }}
            </Button>
            <template v-if="message.rtf">
              <Button variant="outline" size="sm" @click="save('message.rtf', message.rtf)">
                <Download />
                {{ t('Download as RTF') }}
              </Button>
              <Button variant="outline" size="sm" @click="rtfToPdf">
                <ArrowRight />
                {{ t('Convert the message to PDF') }}
              </Button>
            </template>
          </div>
        </div>

        <Button variant="ghost" @click="reset">
          <RotateCcw />
          {{ t('Open another file') }}
        </Button>
      </CardContent>
    </Card>

    <AboutFileTypes :slugs="['winmail-dat']" />
  </div>
</template>
