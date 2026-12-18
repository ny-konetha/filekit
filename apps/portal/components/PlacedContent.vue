<script setup lang="ts">
import { BASELINE, CSS_FONTS, fontSize, HIGHLIGHT_OPACITY, LINE_HEIGHT, type MeasureLine, type OverlayItem, textLines } from '@/lib/pdfOverlay'

// How a placed item looks on the page, drawn to match what's saved in the PDF.
// Text is SVG in points, stretched to the PDF font's exact line widths.

const props = defineProps<{
  item: OverlayItem
  /** Screen pixels per point */
  scale: number
  imageUrl?: string
  measure?: MeasureLine | null
}>()

const lines = computed(() => {
  const item = props.item
  if (item.kind !== 'text')
    return []
  const size = fontSize(item)
  return textLines(item.text).map((text, i) => {
    const width = props.measure?.(text, item.font, item.bold)
    return { text, y: (i + BASELINE) * size * LINE_HEIGHT, length: width ? width * size : undefined }
  })
})
</script>

<template>
  <img v-if="item.kind === 'image'" :src="imageUrl" alt="" draggable="false" class="pointer-events-none size-full">
  <div v-else-if="item.kind === 'whiteout'" class="pointer-events-none size-full" :style="{ backgroundColor: item.color }" />
  <!-- See-through, to check what's under it; solid in the saved PDF -->
  <div v-else-if="item.kind === 'redact'" class="pointer-events-none size-full bg-black/70" />
  <div
    v-else-if="item.kind === 'highlight'"
    class="pointer-events-none size-full mix-blend-multiply"
    :style="{ backgroundColor: item.color, opacity: HIGHLIGHT_OPACITY }"
  />
  <div
    v-else-if="item.kind === 'rect'"
    class="pointer-events-none size-full"
    :style="{ border: `${Math.min(item.strokeWidth, item.width / 2, item.height / 2) * scale}px solid ${item.color}` }"
  />
  <svg
    v-else
    class="pointer-events-none size-full overflow-visible"
    :viewBox="`0 0 ${item.width} ${item.height}`"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <text
      v-for="(line, i) in lines"
      :key="i"
      x="0"
      :y="line.y"
      :font-size="fontSize(item)"
      :font-family="CSS_FONTS[item.font]"
      :font-weight="item.bold ? 700 : 400"
      :fill="item.color"
      :textLength="line.length || undefined"
      lengthAdjust="spacingAndGlyphs"
      xml:space="preserve"
    >{{ line.text }}</text>
  </svg>
</template>
