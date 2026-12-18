<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowLeft, ArrowRight, Download, FileText, LoaderCircle, RotateCcw, RotateCw, ShieldCheck, SquareCheck, Trash2, Undo2 } from '@lucide/vue'
import { useSortable } from '@vueuse/integrations/useSortable'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import { formatSize } from '@/lib/imageProcess'
import { organizePdf, PdfOrganizeError } from '@/lib/pdfOrganize'
import { openPdf, PdfRenderError, renderThumbnail } from '@/lib/pdfRender'

// Shared UI for Organize PDF, Rotate PDF and Delete PDF Pages: thumbnails of
// every page to reorder (drag, or the arrows), rotate and delete, then save
// a new PDF. Everything runs in the browser.

const props = withDefaults(defineProps<{
  /** Which task the page is for: changes the hints and the order of the tools */
  mode?: 'organize' | 'rotate' | 'delete'
  fileNameSuffix?: string
}>(), {
  mode: 'organize',
  fileNameSuffix: '-organized',
})

const MAX_FILE_SIZE = 200 * 1024 * 1024
const MAX_PAGES = 500

interface PageItem {
  id: number
  source: number // 1-based page number in the original
  rotation: number // degrees added: 0, 90, 180, 270
  thumb: string | null
}

const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

const file = ref<File | null>(null)
const pdf = shallowRef<PDFDocumentProxy | null>(null)
const pages = ref<PageItem[]>([])
const selected = ref(new Set<number>())
const opening = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const result = ref<{ url: string, size: number } | null>(null)
const gridRef = ref<HTMLElement | null>(null)
let lastDragEnd = 0
let loadId = 0

const pageCount = computed(() => pdf.value?.numPages ?? 0)
const changed = computed(() =>
  pages.value.length !== pageCount.value
  || pages.value.some((page, i) => page.source !== i + 1 || page.rotation !== 0),
)
const targets = computed(() => selected.value.size ? pages.value.filter(page => selected.value.has(page.id)) : pages.value)
const fileName = computed(() => `${file.value?.name.replace(/\.[^.]+$/, '') || 'document'}${props.fileNameSuffix}.pdf`)
const hint = computed(() => ({
  organize: t('Drag pages to change their order. Click pages to select them, then rotate or delete them.'),
  rotate: t('Rotate single pages with the buttons under them, or select pages (or none, for all) and use Rotate left / right.'),
  delete: t('Click the pages you want to remove to select them, then press Delete. You can also delete pages one by one.'),
})[props.mode])

useSortable(gridRef, pages, {
  watchElement: true,
  animation: 150,
  // On touch screens, wait for a short press so the page can still be scrolled
  delay: 200,
  delayOnTouchOnly: true,
  filter: 'button',
  preventOnFilter: false,
  ghostClass: 'opacity-40',
  onEnd: () => {
    lastDragEnd = Date.now()
  },
})

function clearResult() {
  if (result.value)
    URL.revokeObjectURL(result.value.url)
  result.value = null
}

// Any change makes a saved result stale
watch(pages, clearResult, { deep: true })

async function onSelect(selectedFile: File) {
  reset()
  const id = ++loadId
  file.value = selectedFile
  opening.value = true
  try {
    const doc = await openPdf(selectedFile, pdfjsAssets)
    if (id !== loadId)
      return
    if (doc.numPages > MAX_PAGES) {
      void doc.loadingTask.destroy()
      throw new PdfRenderError(t('This PDF has {numPages} pages. You can organize up to {max} pages at a time.', { numPages: doc.numPages, max: MAX_PAGES }))
    }
    pdf.value = doc
    pages.value = Array.from({ length: doc.numPages }, (_, i) => ({ id: i, source: i + 1, rotation: 0, thumb: null }))
  }
  catch (err: any) {
    error.value = err instanceof PdfRenderError ? err.message : t('Could not open this PDF.')
    file.value = null
    return
  }
  finally {
    opening.value = false
  }
  // Thumbnails appear one by one; the pages can already be edited meanwhile
  for (const page of [...pages.value]) {
    if (id !== loadId || !pdf.value)
      return
    try {
      const image = await renderThumbnail(pdf.value, page.source)
      if (id !== loadId)
        return
      const item = pages.value.find(p => p.id === page.id)
      if (item)
        item.thumb = URL.createObjectURL(image.blob)
    }
    catch {
      // Leave the placeholder: the page itself is still kept in the PDF
    }
  }
}

function toggle(page: PageItem) {
  if (Date.now() - lastDragEnd < 300)
    return // the click that ends a drag
  const set = new Set(selected.value)
  if (set.has(page.id))
    set.delete(page.id)
  else
    set.add(page.id)
  selected.value = set
}

function selectAll() {
  selected.value = selected.value.size === pages.value.length ? new Set() : new Set(pages.value.map(page => page.id))
}

function rotate(list: PageItem[], degrees: number) {
  for (const page of list)
    page.rotation = (page.rotation + degrees + 360) % 360
}

function remove(list: PageItem[]) {
  const ids = new Set(list.map(page => page.id))
  for (const page of pages.value) {
    if (ids.has(page.id) && page.thumb)
      URL.revokeObjectURL(page.thumb)
  }
  pages.value = pages.value.filter(page => !ids.has(page.id))
  selected.value = new Set([...selected.value].filter(id => !ids.has(id)))
}

function move(index: number, delta: number) {
  const target = index + delta
  if (target < 0 || target >= pages.value.length)
    return
  const list = pages.value
  ;[list[index], list[target]] = [list[target]!, list[index]!]
}

function restore() {
  // Back to the original pages, keeping the thumbnails already made
  const thumbs = new Map(pages.value.map(page => [page.source, page.thumb]))
  pages.value = Array.from({ length: pageCount.value }, (_, i) => ({
    id: i,
    source: i + 1,
    rotation: 0,
    thumb: thumbs.get(i + 1) ?? null,
  }))
  selected.value = new Set()
  // Deleted pages lost their thumbnails: make them again
  if (pdf.value) {
    const doc = pdf.value
    const id = loadId
    void (async () => {
      for (const page of pages.value.filter(p => !p.thumb)) {
        try {
          const image = await renderThumbnail(doc, page.source)
          if (id === loadId)
            page.thumb = URL.createObjectURL(image.blob)
        }
        catch {}
      }
    })()
  }
}

async function save() {
  if (!file.value || !pages.value.length)
    return
  saving.value = true
  error.value = null
  clearResult()
  try {
    const blob = await organizePdf(file.value, pages.value.map(page => ({ source: page.source, rotation: page.rotation })))
    result.value = { url: URL.createObjectURL(blob), size: blob.size }
  }
  catch (err: any) {
    error.value = err instanceof PdfOrganizeError ? err.message : t('Could not create the PDF.')
  }
  finally {
    saving.value = false
  }
}

function reset() {
  loadId++
  clearResult()
  for (const page of pages.value) {
    if (page.thumb)
      URL.revokeObjectURL(page.thumb)
  }
  pages.value = []
  selected.value = new Set()
  void pdf.value?.loadingTask.destroy()
  pdf.value = null
  file.value = null
  error.value = null
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="space-y-6">
    <ErrorAlert v-if="error" :message="error" @dismiss="error = null" />

    <template v-if="!pdf">
      <div v-if="opening" class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-sm">
        <LoaderCircle class="size-4 animate-spin" />
        {{ t('Opening {name}…', { name: file?.name }) }}
      </div>
      <FileDropzone
        v-else
        :accept="['application/pdf']"
        :max-size="MAX_FILE_SIZE"
        :hint="t('PDF · up to {size}, {max} pages', { size: formatSize(MAX_FILE_SIZE), max: MAX_PAGES })"
        @select="onSelect"
        @error="message => (error = message)"
      />
      <p class="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
        <ShieldCheck class="size-4" />
        {{ t('Your PDF is edited on your device and never uploaded.') }}
      </p>
    </template>

    <div v-else class="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <!-- Pages -->
      <Card>
        <CardHeader>
          <CardTitle class="flex min-w-0 items-center gap-2">
            <FileText class="size-4 shrink-0" />
            <span class="truncate">{{ file?.name }}</span>
          </CardTitle>
          <CardDescription>
            {{ pageCount === 1 ? t('{count} of 1 page', { count: pages.length }) : t('{count} of {total} pages', { count: pages.length, total: pageCount }) }}
            <template v-if="selected.size"> {{ t('· {size} selected', { size: selected.size }) }}</template>
          </CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" :disabled="saving" @click="reset">
              <RotateCcw />
              {{ t('New PDF') }}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-4">
          <p class="text-muted-foreground text-sm">{{ hint }}</p>

          <!-- Tools for the selected pages, or all pages when none are selected -->
          <div class="flex flex-wrap gap-2" role="toolbar" :aria-label="t('Page tools')">
            <Button variant="outline" size="sm" :disabled="saving || !pages.length" @click="selectAll">
              <SquareCheck />
              {{ selected.size === pages.length && pages.length ? t('Select none') : t('Select all') }}
            </Button>
            <template v-if="mode === 'delete'">
              <Button variant="destructive" size="sm" :disabled="saving || !selected.size" @click="remove(targets)">
                <Trash2 />
                {{ selected.size === 0 ? t('Delete pages') : selected.size === 1 ? t('Delete 1 page') : t('Delete {count} pages', { count: selected.size }) }}
              </Button>
            </template>
            <Button variant="outline" size="sm" :disabled="saving || !pages.length" @click="rotate(targets, -90)">
              <RotateCcw />
              {{ selected.size ? t('Rotate selected left') : t('Rotate all left') }}
            </Button>
            <Button variant="outline" size="sm" :disabled="saving || !pages.length" @click="rotate(targets, 90)">
              <RotateCw />
              {{ selected.size ? t('Rotate selected right') : t('Rotate all right') }}
            </Button>
            <Button v-if="mode !== 'delete'" variant="outline" size="sm" :disabled="saving || !selected.size" @click="remove(targets)">
              <Trash2 />
              {{ t('Delete selected') }}
            </Button>
            <Button variant="ghost" size="sm" :disabled="saving || !changed" @click="restore">
              <Undo2 />
              {{ t('Undo all changes') }}
            </Button>
          </div>

          <ol ref="gridRef" class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            <li
              v-for="(page, index) in pages"
              :key="page.id"
              class="bg-card relative cursor-grab touch-manipulation overflow-hidden rounded-lg border-2 transition-colors select-none active:cursor-grabbing"
              :class="selected.has(page.id) ? 'border-primary' : 'border-transparent ring-1 ring-border'"
              :aria-label="t('Page {source}{rotation}{selected}', { source: page.source, rotation: page.rotation ? t(', rotated {rotation}°', { rotation: page.rotation }) : '', selected: selected.has(page.id) ? t(', selected') : '' })"
              @click="toggle(page)"
            >
              <div class="bg-muted flex aspect-square items-center justify-center p-2">
                <img
                  v-if="page.thumb"
                  :src="page.thumb"
                  alt=""
                  draggable="false"
                  class="max-h-full max-w-full shadow-sm transition-transform duration-200"
                  :style="{ transform: `rotate(${page.rotation}deg)` }"
                >
                <LoaderCircle v-else class="text-muted-foreground size-5 animate-spin" />
              </div>
              <span
                class="absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded border text-xs"
                :class="selected.has(page.id) ? 'bg-primary text-primary-foreground border-primary' : 'bg-background/90'"
                aria-hidden="true"
              >
                <template v-if="selected.has(page.id)">✓</template>
              </span>
              <div class="flex items-center gap-0.5 border-t p-1">
                <span class="min-w-0 flex-1 truncate px-1 text-xs font-medium tabular-nums">{{ page.source }}</span>
                <Button
                  variant="ghost" size="icon-xs" :disabled="saving || index === 0"
                  :aria-label="t('Move page {source} earlier', { source: page.source })" @click.stop="move(index, -1)"
                >
                  <ArrowLeft />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="saving || index === pages.length - 1"
                  :aria-label="t('Move page {source} later', { source: page.source })" @click.stop="move(index, 1)"
                >
                  <ArrowRight />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="saving"
                  :aria-label="t('Rotate page {source} right', { source: page.source })" @click.stop="rotate([page], 90)"
                >
                  <RotateCw />
                </Button>
                <Button
                  variant="ghost" size="icon-xs" :disabled="saving"
                  :aria-label="t('Delete page {source}', { source: page.source })" @click.stop="remove([page])"
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          </ol>
          <p v-if="!pages.length" class="text-muted-foreground py-8 text-center text-sm">
            {{ t('All pages were deleted. Use “Undo all changes” to get them back.') }}
          </p>
        </CardContent>
      </Card>

      <!-- Save -->
      <Card class="self-start lg:sticky lg:top-20">
        <CardContent class="space-y-4">
          <p class="text-sm">
            <span class="font-semibold">{{ pages.length === 1 ? t('1 page in the new PDF') : t('{count} pages in the new PDF', { count: pages.length }) }}</span>
            <span v-if="pages.length !== pageCount" class="text-muted-foreground">{{ t('({count} deleted)', { count: pageCount - pages.length }) }}</span>
          </p>
          <Button v-if="!result" class="w-full" :disabled="saving || !pages.length || !changed" @click="save">
            <LoaderCircle v-if="saving" class="animate-spin" />
            {{ saving ? t('Saving…') : t('Save PDF') }}
          </Button>
          <p v-if="!changed && !result" class="text-muted-foreground text-xs">{{ t('Make a change to the pages first.') }}</p>
          <template v-if="result">
            <p class="text-muted-foreground text-sm">
              <span class="text-foreground font-medium">{{ fileName }}</span> · {{ formatSize(result.size) }}
            </p>
            <Button as-child class="w-full">
              <a :href="result.url" :download="fileName">
                <Download />
                {{ t('Download PDF') }}
              </a>
            </Button>
          </template>
          <p class="text-muted-foreground flex items-center gap-1.5 text-xs">
            <ShieldCheck class="size-3.5 shrink-0" />
            {{ t('Edited on your device. Nothing is uploaded.') }}
          </p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
