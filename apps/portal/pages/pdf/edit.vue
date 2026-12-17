<script setup lang="ts">
import { Bold, Eraser, FilePen, Highlighter, ImagePlus, Minus, PenLine, Plus, Square, Type, X } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { formatSize, IMAGE_ACCEPT, ImageProcessError } from '@/lib/imageProcess'
import { fontSize, type OverlayImage, type OverlayItem, pictureFromFile, type ShapeItem, type TextFont, type TextItem } from '@/lib/pdfOverlay'
import type { Signature } from '@/lib/signature'

useToolSeo('/pdf/edit')

const MAX_PICTURE_SIZE = 20 * 1024 * 1024
const MIN_FONT = 6
const MAX_FONT = 144

const TEXT_COLORS = [
  { label: 'Black', css: '#000000' },
  { label: 'Grey', css: '#6b7280' },
  { label: 'Blue', css: '#1d4ed8' },
  { label: 'Red', css: '#dc2626' },
  { label: 'Green', css: '#15803d' },
  { label: 'White', css: '#ffffff' },
]
const HIGHLIGHT_COLORS = [
  { label: 'Yellow', css: '#ffe74c' },
  { label: 'Green', css: '#9be564' },
  { label: 'Pink', css: '#ff9ecf' },
  { label: 'Blue', css: '#8ecbff' },
]
const FONTS: { value: TextFont, label: string, css: string }[] = [
  { value: 'sans', label: 'Sans', css: 'Helvetica, Arial, sans-serif' },
  { value: 'serif', label: 'Serif', css: '"Times New Roman", Times, serif' },
  { value: 'mono', label: 'Mono', css: '"Courier New", Courier, monospace' },
]
const STROKES = [
  { value: 1, label: 'Thin' },
  { value: 2, label: 'Medium' },
  { value: 4, label: 'Thick' },
]
const TITLES: Record<OverlayItem['kind'], string> = {
  text: 'Selected text',
  image: 'Selected picture',
  whiteout: 'Selected white-out',
  highlight: 'Selected highlight',
  rect: 'Selected rectangle',
}

const editor = usePageOverlay({ action: 'it can\'t be edited', suffix: 'edited' })
const images = ref<OverlayImage[]>([])
const signing = ref(false)
const textArea = ref<HTMLTextAreaElement | null>(null)

const selected = computed(() => editor.selected)
const selectedText = computed(() => selected.value?.kind === 'text' ? selected.value : null)
const selectedShape = computed(() => selected.value && selected.value.kind !== 'text' && selected.value.kind !== 'image' ? selected.value as ShapeItem : null)
const textSize = computed(() => selectedText.value ? Math.round(fontSize(selectedText.value) * 10) / 10 : 0)

// ---------- Adding ----------

async function addText() {
  const size = 14
  const item = editor.place({ kind: 'text', text: '', font: 'sans', bold: false, color: '#000000', ...editor.centred(140, size * 1.25) }) as TextItem
  editor.setText(item, { text: 'Your text' }, size)
  await focusText(true)
}

function addShape(kind: ShapeItem['kind']) {
  const shapes = {
    whiteout: { size: [160, 32], color: '#ffffff' },
    highlight: { size: [160, 18], color: HIGHLIGHT_COLORS[0]!.css },
    rect: { size: [160, 90], color: '#dc2626' },
  } as const
  const { size: [width, height], color } = shapes[kind]
  editor.place({ kind, color, strokeWidth: 2, ...editor.centred(width, height) })
}

async function onPicture(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file)
    return
  if (file.size > MAX_PICTURE_SIZE) {
    editor.error = `This picture is too big. Choose one up to ${formatSize(MAX_PICTURE_SIZE)}.`
    return
  }
  try {
    const picture = await pictureFromFile(file)
    images.value.push(picture)
    editor.placeImage(picture, 0.4, 250)
  }
  catch (err: any) {
    editor.error = err instanceof ImageProcessError ? err.message : 'Could not read this picture.'
  }
}

function onSignature(signature: Signature) {
  images.value.push(signature)
  editor.placeImage(signature)
  signing.value = false
}

function forgetImage(image: OverlayImage) {
  editor.removeImage(image.id)
  images.value = images.value.filter(i => i.id !== image.id)
  URL.revokeObjectURL(image.url)
}

// ---------- Text ----------

async function focusText(selectAll = false) {
  await nextTick()
  textArea.value?.focus()
  if (selectAll)
    textArea.value?.select()
}

function onEdit(item: OverlayItem) {
  if (item.kind === 'text')
    void focusText()
}

function setTextSize(size: number) {
  if (selectedText.value && Number.isFinite(size))
    editor.setText(selectedText.value, {}, Math.min(Math.max(size, MIN_FONT), MAX_FONT))
}

onBeforeUnmount(() => {
  for (const image of images.value)
    URL.revokeObjectURL(image.url)
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <FilePen class="size-7" />
        Edit PDF
      </h1>
      <p class="text-muted-foreground">
        Add text, pictures and your signature to a PDF, cover mistakes with white-out, and highlight or box what
        matters. It all happens in your browser, so your PDF is never uploaded.
      </p>
    </header>

    <PageOverlayView
      :editor="editor"
      :images="images"
      image-label="Picture"
      privacy-note="Your PDF is edited on your device and never uploaded."
      save-label="Save PDF"
      saving-label="Saving…"
      empty-hint="Add text or something else to the page first."
      @save="editor.save(images, 'Could not save this PDF.')"
      @edit="onEdit"
    >
      <Card>
        <CardContent class="space-y-4">
          <h3 class="text-sm font-semibold">Add to page {{ editor.pageNumber }}</h3>
          <div class="grid grid-cols-2 gap-2">
            <Button variant="outline" class="justify-start" @click="addText">
              <Type />
              Text
            </Button>
            <Button variant="outline" class="justify-start" as-child>
              <label class="cursor-pointer">
                <ImagePlus />
                Picture
                <input type="file" :accept="IMAGE_ACCEPT.join(',')" class="sr-only" @change="onPicture">
              </label>
            </Button>
            <Button variant="outline" class="justify-start" :aria-pressed="signing" @click="signing = !signing">
              <PenLine />
              Signature
            </Button>
            <Button variant="outline" class="justify-start" @click="addShape('whiteout')">
              <Eraser />
              White-out
            </Button>
            <Button variant="outline" class="justify-start" @click="addShape('highlight')">
              <Highlighter />
              Highlight
            </Button>
            <Button variant="outline" class="justify-start" @click="addShape('rect')">
              <Square />
              Rectangle
            </Button>
          </div>

          <div v-if="signing" class="space-y-2 rounded-lg border p-3">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold">Make your signature</h3>
              <Button variant="ghost" size="icon-sm" aria-label="Close" @click="signing = false">
                <X />
              </Button>
            </div>
            <SignatureMaker @create="onSignature" @error="message => (editor.error = message)" />
          </div>

          <OverlayImageShelf
            :images="images"
            :page-number="editor.pageNumber"
            title="Your pictures and signatures"
            noun="picture"
            @place="image => editor.placeImage(image)"
            @delete="forgetImage"
          />
        </CardContent>
      </Card>

      <SelectedItemPanel
        v-if="selected"
        :editor="editor"
        :title="TITLES[selected.kind]"
        :sizable="selected.kind === 'image'"
        :hint="selectedText ? 'Drag to move it, or drag a corner to make the text bigger. Double-click it to edit.' : undefined"
      >
        <template v-if="selectedText">
          <textarea
            ref="textArea"
            :value="selectedText.text"
            rows="3"
            maxlength="1000"
            aria-label="Text"
            class="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-3"
            @input="editor.setText(selectedText, { text: ($event.target as HTMLTextAreaElement).value })"
          />
          <div class="flex items-center gap-2">
            <div class="bg-muted inline-flex flex-1 rounded-md p-0.5" role="radiogroup" aria-label="Font">
              <button
                v-for="font in FONTS"
                :key="font.value"
                type="button"
                role="radio"
                class="flex-1 rounded px-2 py-1 text-sm transition-colors"
                :class="selectedText.font === font.value ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'"
                :style="{ fontFamily: font.css }"
                :aria-checked="selectedText.font === font.value"
                @click="editor.setText(selectedText, { font: font.value })"
              >
                {{ font.label }}
              </button>
            </div>
            <Button
              :variant="selectedText.bold ? 'default' : 'outline'"
              size="icon-sm"
              aria-label="Bold"
              :aria-pressed="selectedText.bold"
              @click="editor.setText(selectedText, { bold: !selectedText.bold })"
            >
              <Bold />
            </Button>
          </div>
          <div class="flex items-center gap-2">
            <label for="text-size" class="text-sm">Size</label>
            <Button variant="outline" size="icon-sm" aria-label="Smaller text" @click="setTextSize(Math.round(textSize) - 1)">
              <Minus />
            </Button>
            <input
              id="text-size"
              type="number"
              :min="MIN_FONT"
              :max="MAX_FONT"
              step="1"
              :value="textSize"
              class="border-input h-8 w-16 rounded-md border bg-transparent px-2 text-center text-sm tabular-nums"
              @change="setTextSize(Number(($event.target as HTMLInputElement).value))"
            >
            <Button variant="outline" size="icon-sm" aria-label="Bigger text" @click="setTextSize(Math.round(textSize) + 1)">
              <Plus />
            </Button>
            <span class="text-muted-foreground text-sm">pt</span>
          </div>
          <ColorSwatches v-model="selectedText.color" :colors="TEXT_COLORS" label="Text colour" />
        </template>

        <template v-else-if="selectedShape?.kind === 'whiteout'">
          <div class="flex items-center gap-2 text-sm">
            <label for="whiteout-color">Colour</label>
            <input id="whiteout-color" v-model="selectedShape.color" type="color" class="h-8 w-12 cursor-pointer rounded border">
            <Button v-if="selectedShape.color !== '#ffffff'" variant="ghost" size="sm" @click="selectedShape.color = '#ffffff'">
              White
            </Button>
          </div>
          <p class="text-muted-foreground text-xs">
            White-out hides what's under it on the page, but that text is still in the file and can be copied out. Don't
            use it to hide private information.
          </p>
        </template>

        <template v-else-if="selectedShape?.kind === 'highlight'">
          <ColorSwatches v-model="selectedShape.color" :colors="HIGHLIGHT_COLORS" label="Highlight colour" />
        </template>

        <template v-else-if="selectedShape?.kind === 'rect'">
          <ColorSwatches v-model="selectedShape.color" :colors="TEXT_COLORS" label="Outline colour" />
          <div class="bg-muted inline-flex w-full rounded-md p-0.5" role="radiogroup" aria-label="Outline thickness">
            <button
              v-for="stroke in STROKES"
              :key="stroke.value"
              type="button"
              role="radio"
              class="flex-1 rounded px-2 py-1 text-sm transition-colors"
              :class="selectedShape.strokeWidth === stroke.value ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'"
              :aria-checked="selectedShape.strokeWidth === stroke.value"
              @click="selectedShape.strokeWidth = stroke.value"
            >
              {{ stroke.label }}
            </button>
          </div>
        </template>
      </SelectedItemPanel>
    </PageOverlayView>
  </div>
</template>
