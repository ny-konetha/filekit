<script setup lang="ts">
import { EyeOff, LoaderCircle, Search, SquarePlus } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { t } from '@/lib/i18n'
import type { Box } from '@/lib/pdfOverlay'
import { canvasMeasurer, findText, offPageText } from '@/lib/pdfFind'
import { redactPdf } from '@/lib/pdfRedact'
import { openPdf, renderPage } from '@/lib/pdfRender'

useToolSeo('/pdf/redact')

/** Pages with boxes are saved as pictures at this resolution */
const DPI = 200

const pdfjsAssets = `/pdfjs/${useRuntimeConfig().public.pdfjsVersion}`

const editor = usePageOverlay({
  action: t('it can\'t be redacted'),
  suffix: 'redacted',
  write: (file, items) => redactPdf(file, items, async (number, boxes) => {
    const { width, height } = (await editor.pdf!.getPage(number)).getViewport({ scale: 1 })
    const image = await renderPage(editor.pdf!, number, DPI, 'image/jpeg', 0.9, (context, scale) => {
      context.fillStyle = '#000000'
      for (const box of boxes) {
        // Whole pixels, outwards: nothing shows at the edges
        const x = Math.floor(box.x * scale)
        const y = Math.floor(box.y * scale)
        context.fillRect(x, y, Math.ceil((box.x + box.width) * scale) - x, Math.ceil((box.y + box.height) * scale) - y)
      }
    })
    return { jpg: await image.blob.arrayBuffer(), width, height }
  }, async (uncropped, pages) => {
    const opened = await openPdf(new File([uncropped], 'uncropped.pdf'), pdfjsAssets)
    try {
      return await offPageText(editor.pdf!, opened, pages)
    }
    finally {
      void opened.loadingTask.destroy()
    }
  }, t('it can\'t be redacted')),
})

const query = ref('')
const searching = ref(false)
const searchResult = ref<string[]>([])

function addBox(box: Box) {
  editor.place({ kind: 'redact', color: '#000000', strokeWidth: 0, ...box })
}

const near = (a: number, b: number) => Math.abs(a - b) < 1

async function markAll() {
  const pdf = editor.pdf
  if (!pdf || searching.value)
    return
  searching.value = true
  searchResult.value = []
  editor.error = null
  try {
    const { boxes, matches, unsearchable } = await findText(pdf, query.value, canvasMeasurer())
    if (editor.pdf !== pdf)
      return // another PDF was opened meanwhile
    const fresh = boxes.filter(box => !editor.items.some(item =>
      item.page === box.page && near(item.x, box.x) && near(item.y, box.y) && near(item.width, box.width) && near(item.height, box.height)))
    editor.placeMany(fresh.map(box => ({ kind: 'redact', color: '#000000', strokeWidth: 0, ...box })))
    const pages = new Set(boxes.map(box => box.page))
    if (pages.size && !pages.has(editor.pageNumber))
      editor.pageNumber = Math.min(...pages)

    const messages = [
      matches === 0
        ? t('Not found. Check the spelling, or mark it by hand.')
        : matches === 1
          ? t('1 match marked, on page {page}.', { page: [...pages].join(', ') })
          : t('{count} matches marked. Pages: {pages}.', { count: matches, pages: [...pages].join(', ') }),
    ]
    if (unsearchable === 1)
      messages.push(t('1 page has no text to search, such as a scan. Check it yourself.'))
    else if (unsearchable > 1)
      messages.push(t('{count} pages have no text to search, such as scans. Check them yourself.', { count: unsearchable }))
    searchResult.value = messages
  }
  catch {
    if (editor.pdf === pdf)
      editor.error = t('Could not search this PDF.')
  }
  finally {
    searching.value = false
  }
}

watch(() => editor.pdf, () => {
  query.value = ''
  searchResult.value = []
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <EyeOff class="size-7" />
        {{ t('Redact PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Black out names, numbers and anything else private in a PDF. What\'s under the boxes is removed from the file for good, not just covered. It all happens in your browser, so your PDF is never uploaded.') }}
      </p>
    </header>

    <PageOverlayView
      :editor="editor"
      :images="[]"
      :image-label="t('Picture')"
      :privacy-note="t('Your PDF is redacted on your device and never uploaded.')"
      :save-label="t('Redact and save PDF')"
      :saving-label="t('Redacting…')"
      :empty-hint="t('Mark something to black out first.')"
      drawable
      @draw="addBox"
      @save="editor.save([], t('Could not redact this PDF.'))"
    >
      <Card>
        <CardContent class="space-y-4">
          <div class="space-y-2">
            <h3 class="text-sm font-semibold">{{ t('Mark what to black out') }}</h3>
            <p class="text-muted-foreground text-xs pointer-coarse:hidden">{{ t('Drag over the page to draw a box.') }}</p>
            <Button variant="outline" class="w-full" @click="addBox(editor.centred(160, 24))">
              <SquarePlus />
              {{ t('Add a box') }}
            </Button>
          </div>

          <form class="space-y-2" @submit.prevent="markAll">
            <label for="redact-find" class="block text-sm font-semibold">{{ t('Find and mark text') }}</label>
            <div class="flex gap-2">
              <input
                id="redact-find"
                v-model="query"
                type="text"
                autocomplete="off"
                maxlength="200"
                :placeholder="t('A name, number or email')"
                class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3"
                @input="searchResult = []"
              >
              <Button type="submit" variant="outline" class="h-9" :disabled="searching || query.trim().length < 2">
                <LoaderCircle v-if="searching" class="animate-spin" />
                <Search v-else />
                {{ t('Mark all') }}
              </Button>
            </div>
            <div class="text-xs" role="status">
              <p v-for="message in searchResult" :key="message">{{ message }}</p>
            </div>
          </form>
        </CardContent>
      </Card>

      <SelectedItemPanel
        v-if="editor.selected"
        :editor="editor"
        :title="t('Selected box')"
        :hint="t('Drag to move it, or drag a corner to resize it. It\'s see-through here so you can check it, and solid black in the saved PDF.')"
      />

      <p v-if="editor.items.length" class="text-muted-foreground px-1 text-xs">
        {{ t('Pages with boxes are saved as pictures, so their text can\'t be selected or searched afterwards. Check every page before you save: the same name may appear in headers, tables or pictures too.') }}
      </p>
    </PageOverlayView>
  </div>
</template>
