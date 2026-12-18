<script setup lang="ts">
import { PenLine, Type } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { locale, t } from '@/lib/i18n'
import { fontSize, type TextItem } from '@/lib/pdfOverlay'
import { INK_COLORS, type Signature } from '@/lib/signature'

useToolSeo('/pdf/sign')

const TEXT_SIZE = 12.8 // points

const editor = usePageOverlay({ action: t('it can\'t be signed'), suffix: 'signed' })
const signatures = ref<Signature[]>([])
const textInput = ref<HTMLInputElement | null>(null)

const selectedText = computed(() => editor.selected?.kind === 'text' ? editor.selected : null)

function onCreate(signature: Signature) {
  signatures.value.push(signature)
  editor.placeImage(signature)
}

function forgetSignature(signature: Signature) {
  editor.removeImage(signature.id)
  signatures.value = signatures.value.filter(s => s.id !== signature.id)
  URL.revokeObjectURL(signature.url)
}

function addText() {
  if (!editor.shown)
    return
  const text = new Date().toLocaleDateString(locale() === 'en' ? undefined : locale(), { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn' } as Intl.DateTimeFormatOptions)
  const item = editor.place({ kind: 'text', text: '', font: 'sans', bold: false, color: INK_COLORS[0]!.css, ...editor.centred(120, TEXT_SIZE * 1.25, 40) }) as TextItem
  editor.setText(item, { text }, TEXT_SIZE)
  item.x = Math.max(0, (editor.shown.width - item.width) / 2)
}

function editText(value: string) {
  if (selectedText.value)
    editor.setText(selectedText.value, { text: value })
}

async function onEdit() {
  await nextTick()
  textInput.value?.focus()
}

onBeforeUnmount(() => {
  for (const signature of signatures.value)
    URL.revokeObjectURL(signature.url)
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <PenLine class="size-7" />
        {{ t('Sign PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Sign a PDF without printing it: draw your signature, type it, or use a photo of it, then place it anywhere on the pages. Add the date or initials too. It all happens in your browser, so your PDF and signature are never uploaded.') }}
      </p>
    </header>

    <PageOverlayView
      :editor="editor"
      :images="signatures"
      :image-label="t('Signature')"
      :privacy-note="t('Your PDF and signature stay on your device and are never uploaded.')"
      :save-label="t('Sign and save PDF')"
      :saving-label="t('Signing…')"
      :empty-hint="t('Make your signature above, then place it on the page.')"
      @save="editor.save(signatures, t('Could not sign this PDF.'))"
      @edit="onEdit"
    >
      <Card>
        <CardContent class="space-y-5">
          <SignatureMaker @create="onCreate" @error="message => (editor.error = message)" />

          <OverlayImageShelf
            :images="signatures"
            :page-number="editor.pageNumber"
            :title="t('Your signatures')"
            :noun="t('signature')"
            @place="editor.placeImage"
            @delete="forgetSignature"
          />

          <Button variant="outline" class="w-full" @click="addText">
            <Type />
            {{ t('Add date or text') }}
          </Button>
        </CardContent>
      </Card>

      <SelectedItemPanel :editor="editor" :title="selectedText ? t('Selected text') : t('Selected signature')" sizable>
        <template v-if="selectedText">
          <input
            ref="textInput"
            :value="selectedText.text"
            type="text"
            maxlength="80"
            :aria-label="t('Text')"
            class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
            @input="editText(($event.target as HTMLInputElement).value)"
          >
          <div class="flex items-center gap-2">
            <span class="text-sm">{{ t('Colour') }}</span>
            <button
              v-for="color in INK_COLORS"
              :key="color.css"
              type="button"
              class="size-6 rounded-full border-2 transition-shadow"
              :class="selectedText.color === color.css ? 'border-background ring-primary ring-2' : 'border-transparent'"
              :style="{ backgroundColor: color.css }"
              :aria-label="t(color.label)"
              :aria-pressed="selectedText.color === color.css"
              @click="selectedText.color = color.css"
            />
            <span class="text-muted-foreground ml-auto text-xs tabular-nums">{{ Math.round(fontSize(selectedText) * 10) / 10 }} pt</span>
          </div>
        </template>
      </SelectedItemPanel>
    </PageOverlayView>
  </div>
</template>
