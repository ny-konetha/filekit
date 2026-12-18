<script setup lang="ts">
import { Check, Copy, Download, Link, Mail, Phone, QrCode, ShieldCheck, TriangleAlert, Type, UserRound, Wifi } from '@lucide/vue'
import type { Component } from 'vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import { colorWarning, type Ecc, makeQr, type QrContent, QrError, type QrKind, qrPng, qrSvg, qrText } from '@/lib/qrCode'

useToolSeo('/image/qr-code')

const KINDS: { value: QrKind, label: string, icon: Component }[] = [
  { value: 'link', label: t('Link'), icon: Link },
  { value: 'text', label: t('Text'), icon: Type },
  { value: 'wifi', label: t('Wi-Fi'), icon: Wifi },
  { value: 'email', label: t('Email'), icon: Mail },
  { value: 'phone', label: t('Phone'), icon: Phone },
  { value: 'contact', label: t('Contact'), icon: UserRound },
]
const ECC: { value: Ecc, label: string, hint: string }[] = [
  { value: 'L', label: t('Low'), hint: t('Smallest code, for screens') },
  { value: 'M', label: t('Medium'), hint: t('Good for most uses') },
  { value: 'Q', label: t('High'), hint: t('For print that may get scuffed') },
  { value: 'H', label: t('Highest'), hint: t('Still scans when partly covered or damaged') },
]
const PNG_SIZES = [512, 1024, 2048]

const kind = ref<QrKind>('link')
const content = reactive({
  link: { url: '' },
  text: { text: '' },
  wifi: { ssid: '', password: '', security: 'WPA' as QrContent['wifi']['security'], hidden: false },
  email: { to: '', subject: '', body: '' },
  phone: { number: '' },
  contact: { firstName: '', lastName: '', phone: '', email: '', organization: '', url: '' },
})
const dark = ref('#000000')
const light = ref('#ffffff')
const ecc = ref<Ecc>('M')
const margin = ref(4)
const pngSize = ref(1024)
const copied = ref(false)
const canCopy = ref(false)
const error = ref<string | null>(null)

const text = computed(() => qrText(kind.value, content[kind.value] as never))
const code = computed(() => {
  if (!text.value)
    return { qr: null, error: null }
  try {
    return { qr: makeQr(text.value, ecc.value, margin.value), error: null }
  }
  catch (err: any) {
    return { qr: null, error: err instanceof QrError ? err.message : t('Could not make this QR code.') }
  }
})
const svg = computed(() => code.value.qr ? qrSvg(code.value.qr, dark.value, light.value) : '')
const warning = computed(() => colorWarning(dark.value, light.value))
const baseName = computed(() => `qr-${kind.value}`)

onMounted(() => {
  canCopy.value = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
})

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

async function downloadPng() {
  if (!code.value.qr)
    return
  try {
    saveBlob(await qrPng(code.value.qr, dark.value, light.value, pngSize.value), `${baseName.value}.png`)
  }
  catch (err: any) {
    error.value = err instanceof QrError ? err.message : t('Could not create the image.')
  }
}

function downloadSvg() {
  if (svg.value)
    saveBlob(new Blob([svg.value], { type: 'image/svg+xml' }), `${baseName.value}.svg`)
}

async function copyImage() {
  if (!code.value.qr)
    return
  try {
    const blob = await qrPng(code.value.qr, dark.value, light.value, 1024)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  }
  catch {
    error.value = t('Your browser didn\'t allow copying the image. Download it instead.')
  }
}

const inputClass = 'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3'
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <QrCode class="size-7" />
        {{ t('QR Code Generator') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make a QR code for a link, text, Wi-Fi network, email, phone number or contact card. Choose the colours, then download it as a PNG or SVG. Codes never expire and aren\'t tracked: they hold your content directly.') }}
      </p>
    </header>

    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <div class="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <!-- What goes in the code -->
      <Card class="self-start">
        <CardContent class="space-y-5">
          <div role="tablist" :aria-label="t('What the QR code holds')" class="bg-muted grid grid-cols-3 gap-1 rounded-md p-1 sm:grid-cols-6">
            <button
              v-for="option in KINDS"
              :key="option.value"
              type="button"
              role="tab"
              :aria-selected="kind === option.value"
              class="flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-sm font-medium transition-colors"
              :class="kind === option.value ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              @click="kind = option.value"
            >
              <component :is="option.icon" class="size-4" />
              {{ option.label }}
            </button>
          </div>

          <div v-if="kind === 'link'" class="space-y-2">
            <label for="qr-url" class="text-sm font-semibold">{{ t('Web address') }}</label>
            <input id="qr-url" v-model="content.link.url" type="url" inputmode="url" placeholder="https://example.com" :class="inputClass">
          </div>

          <div v-else-if="kind === 'text'" class="space-y-2">
            <label for="qr-text" class="text-sm font-semibold">{{ t('Text') }}</label>
            <textarea
              id="qr-text"
              v-model="content.text.text"
              rows="5"
              :placeholder="t('Anything you like')"
              :class="[inputClass, 'h-auto py-2']"
            />
          </div>

          <div v-else-if="kind === 'wifi'" class="space-y-4">
            <div class="space-y-2">
              <label for="qr-ssid" class="text-sm font-semibold">{{ t('Network name (SSID)') }}</label>
              <input id="qr-ssid" v-model="content.wifi.ssid" type="text" autocomplete="off" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-security" class="text-sm font-semibold">{{ t('Security') }}</label>
              <select id="qr-security" v-model="content.wifi.security" :class="inputClass">
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">{{ t('None (open network)') }}</option>
              </select>
            </div>
            <PasswordField
              v-if="content.wifi.security !== 'nopass'"
              id="qr-password"
              v-model="content.wifi.password"
              :label="t('Password')"
              autocomplete="off"
            />
            <label class="flex items-center gap-2 text-sm">
              <input v-model="content.wifi.hidden" type="checkbox" class="accent-primary">
              {{ t('Hidden network') }}
            </label>
            <p class="text-muted-foreground text-xs">{{ t('Guests scan the code with their phone camera to join, without typing the password.') }}</p>
          </div>

          <div v-else-if="kind === 'email'" class="space-y-4">
            <div class="space-y-2">
              <label for="qr-to" class="text-sm font-semibold">{{ t('Email address') }}</label>
              <input id="qr-to" v-model="content.email.to" type="email" placeholder="name@example.com" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-subject" class="text-sm font-semibold">{{ t('Subject') }} <span class="text-muted-foreground font-normal">{{ t('(optional)') }}</span></label>
              <input id="qr-subject" v-model="content.email.subject" type="text" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-body" class="text-sm font-semibold">{{ t('Message') }} <span class="text-muted-foreground font-normal">{{ t('(optional)') }}</span></label>
              <textarea id="qr-body" v-model="content.email.body" rows="3" :class="[inputClass, 'h-auto py-2']" />
            </div>
          </div>

          <div v-else-if="kind === 'phone'" class="space-y-2">
            <label for="qr-phone" class="text-sm font-semibold">{{ t('Phone number') }}</label>
            <input id="qr-phone" v-model="content.phone.number" type="tel" placeholder="+66 81 234 5678" :class="inputClass">
            <p class="text-muted-foreground text-xs">{{ t('Include the country code, like +66, so it works for everyone.') }}</p>
          </div>

          <div v-else class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <label for="qr-first" class="text-sm font-semibold">{{ t('First name') }}</label>
              <input id="qr-first" v-model="content.contact.firstName" type="text" autocomplete="off" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-last" class="text-sm font-semibold">{{ t('Last name') }}</label>
              <input id="qr-last" v-model="content.contact.lastName" type="text" autocomplete="off" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-cphone" class="text-sm font-semibold">{{ t('Phone') }}</label>
              <input id="qr-cphone" v-model="content.contact.phone" type="tel" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-cemail" class="text-sm font-semibold">{{ t('Email') }}</label>
              <input id="qr-cemail" v-model="content.contact.email" type="email" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-org" class="text-sm font-semibold">{{ t('Company') }}</label>
              <input id="qr-org" v-model="content.contact.organization" type="text" :class="inputClass">
            </div>
            <div class="space-y-2">
              <label for="qr-curl" class="text-sm font-semibold">{{ t('Website') }}</label>
              <input id="qr-curl" v-model="content.contact.url" type="url" :class="inputClass">
            </div>
            <p class="text-muted-foreground text-xs sm:col-span-2">{{ t('Scanning it offers to save the contact to the phone.') }}</p>
          </div>

          <p class="text-muted-foreground flex items-center gap-1.5 text-sm">
            <ShieldCheck class="size-4 shrink-0" />
            {{ t('Made in your browser: nothing you type is sent anywhere.') }}
          </p>
        </CardContent>
      </Card>

      <!-- The code, its look and downloads -->
      <Card class="self-start">
        <CardContent class="space-y-5">
          <div class="bg-muted flex aspect-square items-center justify-center rounded-lg p-4">
            <!-- eslint-disable-next-line vue/no-v-html -- generated by qrSvg from the QR matrix and two colour values -->
            <div v-if="svg" class="size-full max-w-72 [&>svg]:size-full" role="img" :aria-label="t('QR code for {text}', { text })" v-html="svg" />
            <p v-else-if="code.error" class="text-destructive p-4 text-center text-sm">{{ code.error }}</p>
            <p v-else class="text-muted-foreground p-4 text-center text-sm">{{ t('Fill in the details and your QR code appears here.') }}</p>
          </div>
          <p v-if="kind === 'link' && text && text !== content.link.url.trim()" class="text-muted-foreground -mt-3 truncate text-xs">
            {{ t('Opens {text}', { text }) }}
          </p>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-2">
              <label for="qr-dark" class="text-sm font-semibold">{{ t('Code colour') }}</label>
              <input id="qr-dark" v-model="dark" type="color" class="h-9 w-full cursor-pointer rounded-md border bg-transparent p-1">
            </div>
            <div class="space-y-2">
              <label for="qr-light" class="text-sm font-semibold">{{ t('Background') }}</label>
              <input id="qr-light" v-model="light" type="color" class="h-9 w-full cursor-pointer rounded-md border bg-transparent p-1">
            </div>
          </div>
          <p v-if="warning" class="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
            {{ warning }}
          </p>

          <div class="space-y-2">
            <label for="qr-ecc" class="text-sm font-semibold">{{ t('Error correction') }}</label>
            <select id="qr-ecc" v-model="ecc" :class="inputClass">
              <option v-for="option in ECC" :key="option.value" :value="option.value">{{ option.label }}: {{ option.hint }}</option>
            </select>
          </div>

          <div class="space-y-2">
            <label for="qr-margin" class="flex justify-between text-sm font-semibold">
              {{ t('Margin') }}
              <span class="text-muted-foreground font-normal tabular-nums">{{ margin }}</span>
            </label>
            <input id="qr-margin" v-model.number="margin" type="range" min="0" max="8" class="accent-primary w-full">
            <p v-if="margin < 2" class="text-muted-foreground text-xs">{{ t('Leave space around the code when you place it, or phones may not find it.') }}</p>
          </div>

          <div class="space-y-2">
            <div class="flex gap-2">
              <Button class="flex-1" :disabled="!code.qr" @click="downloadPng">
                <Download />
                PNG
              </Button>
              <select v-model.number="pngSize" :aria-label="t('PNG size')" :class="[inputClass, 'w-28']" :disabled="!code.qr">
                <option v-for="px in PNG_SIZES" :key="px" :value="px">{{ px }} px</option>
              </select>
            </div>
            <div class="flex gap-2">
              <Button variant="outline" class="flex-1" :disabled="!code.qr" @click="downloadSvg">
                <Download />
                SVG
              </Button>
              <Button v-if="canCopy" variant="outline" class="flex-1" :disabled="!code.qr" @click="copyImage">
                <Check v-if="copied" />
                <Copy v-else />
                {{ copied ? t('Copied') : t('Copy') }}
              </Button>
            </div>
            <p class="text-muted-foreground text-xs">{{ t('SVG stays sharp at any size: best for print.') }}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
