// The working state of a tool that places things on PDF pages (Sign PDF,
// Edit PDF): the open PDF, the page shown, what's placed where, and saving.
// Returned as one reactive object, for the page and <PageOverlayView>.

import type { PDFDocumentProxy } from 'pdfjs-dist'
import { t } from '@/lib/i18n'
import { PdfEditError } from '@/lib/pdfEdit'
import {
  type Box,
  drawOverlay,
  fontSize,
  LINE_HEIGHT,
  loadTextMeasurer,
  type MeasureLine,
  type OverlayImage,
  type OverlayItem,
  TEXT_CHARSET_ERROR,
  textBox,
  type TextItem,
  textLines,
} from '@/lib/pdfOverlay'
import { openPdf, PdfRenderError, renderPage } from '@/lib/pdfRender'

type NewItem = OverlayItem extends infer T ? T extends OverlayItem ? Omit<T, 'id' | 'page'> : never : never

export interface PageOverlayOptions {
  /** Finishes "This PDF has editing restrictions…, so <action>" */
  action: string
  /** Added to the saved file's name, e.g. "signed" */
  suffix: string
  /** Makes the saved PDF (default: the items drawn on the pages) */
  write?: (file: File, items: OverlayItem[]) => Promise<Blob>
}

const PREVIEW_DPI = 130
/** Zoomed in, the page is drawn again sharper, up to this */
const MAX_DPI = 300
const MIN_SIZE = 6 // points

export function usePageOverlay(options: PageOverlayOptions) {
  const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

  const file = ref<File | null>(null)
  const pdf = shallowRef<PDFDocumentProxy | null>(null)
  const opening = ref(false)
  const pageNumber = ref(1)
  const shown = ref<{ page: number, url: string, width: number, height: number, dpi: number } | null>(null)
  const rendering = ref(false)
  const items = ref<OverlayItem[]>([])
  const selectedId = ref<number | null>(null)
  const result = ref<{ url: string, size: number } | null>(null)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const measure = shallowRef<MeasureLine | null>(null)
  /** Screen pixels per PDF point, set by the page view as it resizes */
  const scale = ref(1)
  /** Resolution the page view needs to look sharp at its size and zoom */
  const wantedDpi = ref(PREVIEW_DPI)
  let nextItemId = 1

  const pageCount = computed(() => pdf.value?.numPages ?? 0)
  const pageItems = computed(() => items.value.filter(item => item.page === pageNumber.value))
  const selected = computed(() => items.value.find(item => item.id === selectedId.value) ?? null)
  const itemsOnOtherPages = computed(() => items.value.length - pageItems.value.length)
  const fileName = computed(() => `${file.value?.name.replace(/\.[^.]+$/, '') || 'document'}-${options.suffix}.pdf`)
  /** Text the PDF fonts can't write: saving would fail */
  const textProblem = computed(() => {
    const check = measure.value
    if (!check)
      return null
    const bad = items.value.some(item => item.kind === 'text' && textBox(check, item, 1) === null)
    return bad ? t(TEXT_CHARSET_ERROR) : null
  })

  onMounted(async () => {
    measure.value = await loadTextMeasurer()
  })

  function clearResult() {
    if (result.value)
      URL.revokeObjectURL(result.value.url)
    result.value = null
  }
  watch(items, clearResult, { deep: true })

  // ---------- Pages ----------

  let renderRun = 0
  /** Draw a page; `sharper` redraws the page shown at a higher resolution, without the loading cover. */
  async function showPage(number: number, sharper = false) {
    if (!pdf.value)
      return
    const run = ++renderRun
    if (!sharper)
      rendering.value = true
    try {
      const page = await pdf.value.getPage(number)
      const { width, height } = page.getViewport({ scale: 1 })
      const dpi = Math.round(Math.min(Math.max(wantedDpi.value, PREVIEW_DPI), MAX_DPI))
      const image = await renderPage(pdf.value, number, dpi, 'image/jpeg', 0.85)
      if (run !== renderRun)
        return
      if (shown.value)
        URL.revokeObjectURL(shown.value.url)
      shown.value = { page: number, url: URL.createObjectURL(image.blob), width, height, dpi }
    }
    catch (err: any) {
      if (run === renderRun)
        error.value = err instanceof PdfRenderError ? err.message : t('Could not show this page.')
    }
    finally {
      if (run === renderRun)
        rendering.value = false
    }
  }
  watch(pageNumber, (number) => {
    selectedId.value = null
    void showPage(number)
  })

  // Zooming in: draw the page again once the zoom settles, if it now looks soft
  let sharpenTimer: ReturnType<typeof setTimeout> | undefined
  watch(wantedDpi, (dpi) => {
    clearTimeout(sharpenTimer)
    sharpenTimer = setTimeout(() => {
      const current = shown.value
      if (current && !rendering.value && Math.min(dpi, MAX_DPI) > current.dpi * 1.2)
        void showPage(current.page, true)
    }, 300)
  })

  async function open(selectedFile: File) {
    reset()
    file.value = selectedFile
    opening.value = true
    try {
      pdf.value = await openPdf(selectedFile, pdfjsAssets)
      pageNumber.value = 1
      await showPage(1)
    }
    catch (err: any) {
      error.value = err instanceof PdfRenderError ? err.message : t('Could not open this PDF.')
      file.value = null
    }
    finally {
      opening.value = false
    }
  }

  function reset() {
    clearResult()
    renderRun++
    clearTimeout(sharpenTimer)
    if (shown.value)
      URL.revokeObjectURL(shown.value.url)
    shown.value = null
    void pdf.value?.loadingTask.destroy()
    pdf.value = null
    file.value = null
    items.value = []
    selectedId.value = null
    error.value = null
  }

  // ---------- Placing ----------

  /** A box of this size in the middle of the page shown, moved down by `offsetY` points */
  function centred(width: number, height: number, offsetY = 0): Box {
    const page = shown.value ?? { width: 0, height: 0 }
    return {
      x: Math.max(0, (page.width - width) / 2),
      y: Math.min(Math.max(0, (page.height - height) / 2 + offsetY), Math.max(0, page.height - height)),
      width,
      height,
    }
  }

  /** Put an item on the page shown and select it. */
  function place(item: NewItem): OverlayItem {
    const placed = { ...item, id: nextItemId++, page: pageNumber.value } as OverlayItem
    items.value.push(placed)
    selectedId.value = placed.id
    return items.value.at(-1)!
  }

  /** Put items on any pages, without selecting them. */
  function placeMany(added: (NewItem & { page: number })[]) {
    items.value.push(...added.map(item => ({ ...item, id: nextItemId++ }) as OverlayItem))
  }

  /** A picture or signature in the middle of the page, `share` of its width (smaller if it's tall). */
  function placeImage(image: OverlayImage, share = 0.35, maxWidth = 180) {
    if (!shown.value)
      return
    const { width: pageWidth, height: pageHeight } = shown.value
    let width = Math.min(maxWidth, pageWidth * share)
    let height = width * (image.height / image.width)
    if (height > pageHeight * 0.3) {
      height = pageHeight * 0.3
      width = height * (image.width / image.height)
    }
    place({ kind: 'image', imageId: image.id, ...centred(width, height) })
  }

  function updateItem(id: number, change: Partial<OverlayItem>) {
    const item = items.value.find(i => i.id === id)
    if (item)
      Object.assign(item, change)
  }

  function removeItem(id: number) {
    items.value = items.value.filter(item => item.id !== id)
    if (selectedId.value === id)
      selectedId.value = null
  }

  function removeImage(imageId: number) {
    items.value = items.value.filter(item => item.kind !== 'image' || item.imageId !== imageId)
    if (selectedId.value !== null && !selected.value)
      selectedId.value = null
  }

  /** The text box for new text or style at a font size (default: its current one), kept on the page. */
  function setText(item: TextItem, change: Partial<Pick<TextItem, 'text' | 'font' | 'bold'>>, size = fontSize(item)) {
    Object.assign(item, change)
    const box = measure.value && textBox(measure.value, item, size)
    if (!box) {
      // Can't be measured (textProblem explains): keep the font size, as it follows from the height
      item.height = textLines(item.text).length * size * LINE_HEIGHT
      return
    }
    const page = shown.value
    item.width = box.width
    item.height = box.height
    if (page) {
      item.x = Math.min(item.x, Math.max(0, page.width - item.width))
      item.y = Math.min(item.y, Math.max(0, page.height - item.height))
    }
  }

  /** Size of the selected item, as a share of the page width */
  const sizePercent = computed(() => selected.value && shown.value ? Math.round((selected.value.width / shown.value.width) * 100) : 0)

  /** Resize the selected item around its centre, keeping its shape and keeping it on the page. */
  function resizeSelected(percent: number) {
    const item = selected.value
    if (!item || !shown.value)
      return
    const { width: pageWidth, height: pageHeight } = shown.value
    const aspect = item.width / item.height
    let width = Math.max((pageWidth * percent) / 100, MIN_SIZE * aspect)
    width = Math.min(width, pageWidth, pageHeight * aspect)
    const height = width / aspect
    const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max)
    Object.assign(item, {
      x: clamp(item.x + (item.width - width) / 2, pageWidth - width),
      y: clamp(item.y + (item.height - height) / 2, pageHeight - height),
      width,
      height,
    })
  }

  /** The selected item, at the same spot on every other page (initials on each page, say). */
  async function copyToAllPages() {
    const item = selected.value
    if (!item || !pdf.value)
      return
    for (let page = 1; page <= pageCount.value; page++) {
      if (page === item.page)
        continue
      const view = (await pdf.value.getPage(page)).getViewport({ scale: 1 })
      // Same distance from the top-left corner, kept on the page if it's smaller
      items.value.push({
        ...item,
        id: nextItemId++,
        page,
        x: Math.min(item.x, Math.max(0, view.width - item.width)),
        y: Math.min(item.y, Math.max(0, view.height - item.height)),
      })
    }
  }

  // ---------- Saving ----------

  async function save(images: OverlayImage[], failure: string) {
    if (!file.value)
      return
    saving.value = true
    error.value = null
    clearResult()
    try {
      const blob = await (options.write?.(file.value, items.value) ?? drawOverlay(file.value, items.value, images, options.action))
      result.value = { url: URL.createObjectURL(blob), size: blob.size }
    }
    catch (err: any) {
      error.value = err instanceof PdfEditError ? err.message : failure
    }
    finally {
      saving.value = false
    }
  }

  onBeforeUnmount(reset)

  return reactive({
    file,
    pdf,
    opening,
    pageNumber,
    shown,
    rendering,
    items,
    selectedId,
    result,
    saving,
    error,
    measure,
    scale,
    wantedDpi,
    pageCount,
    pageItems,
    selected,
    itemsOnOtherPages,
    fileName,
    textProblem,
    sizePercent,
    open,
    reset,
    centred,
    place,
    placeMany,
    placeImage,
    updateItem,
    removeItem,
    removeImage,
    setText,
    resizeSelected,
    copyToAllPages,
    save,
  })
}

export type PageOverlay = ReturnType<typeof usePageOverlay>
