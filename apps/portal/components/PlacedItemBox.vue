<script setup lang="ts">
import { t } from '@/lib/i18n'
import type { Box } from '@/lib/pdfOverlay'
import { X } from '@lucide/vue'

// Something placed on a page (its look comes from the slot): drag to move,
// drag a corner to resize, arrow keys to nudge, Delete to remove. Positions are
// in PDF points; `scale` is screen pixels per point.

const props = withDefaults(defineProps<{
  item: Box
  pageWidth: number
  pageHeight: number
  scale: number
  selected: boolean
  /** Read out by screen readers, e.g. "Signature" */
  label: string
  /** Resizing keeps the shape (pictures, text); shapes can be stretched freely */
  keepAspect?: boolean
}>(), { keepAspect: true })

const emit = defineEmits<{
  update: [change: Partial<Box>]
  select: []
  remove: []
  /** Double-clicked: edit what's in it */
  edit: []
}>()

const MIN_SIZE = 6 // points
const box = ref<HTMLElement | null>(null)
type Corner = 'nw' | 'ne' | 'sw' | 'se'
// Each handle's grab area sits mostly outside the box, overlapping it by only
// a few pixels, so even a small text box can still be grabbed to move it. The
// dot is centred on the corner.
const CORNERS: { corner: Corner, place: string, dot: string, cursor: string }[] = [
  { corner: 'nw', place: '-top-4 -left-4 pointer-coarse:-top-6 pointer-coarse:-left-6', dot: 'top-2.5 left-2.5 pointer-coarse:top-4.5 pointer-coarse:left-4.5', cursor: 'cursor-nwse-resize' },
  { corner: 'ne', place: '-top-4 -right-4 pointer-coarse:-top-6 pointer-coarse:-right-6', dot: 'top-2.5 right-2.5 pointer-coarse:top-4.5 pointer-coarse:right-4.5', cursor: 'cursor-nesw-resize' },
  { corner: 'sw', place: '-bottom-4 -left-4 pointer-coarse:-bottom-6 pointer-coarse:-left-6', dot: 'bottom-2.5 left-2.5 pointer-coarse:bottom-4.5 pointer-coarse:left-4.5', cursor: 'cursor-nesw-resize' },
  { corner: 'se', place: '-bottom-4 -right-4 pointer-coarse:-bottom-6 pointer-coarse:-right-6', dot: 'bottom-2.5 right-2.5 pointer-coarse:bottom-4.5 pointer-coarse:right-4.5', cursor: 'cursor-nwse-resize' },
]
let drag: { mode: 'move' | Corner, startX: number, startY: number, x: number, y: number, width: number, height: number } | null = null

const style = computed(() => ({
  left: `${(props.item.x / props.pageWidth) * 100}%`,
  top: `${(props.item.y / props.pageHeight) * 100}%`,
  width: `${(props.item.width / props.pageWidth) * 100}%`,
  height: `${(props.item.height / props.pageHeight) * 100}%`,
}))

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function onPointerDown(event: PointerEvent, mode: 'move' | Corner) {
  if (event.button !== 0)
    return
  event.preventDefault()
  event.stopPropagation()
  // preventDefault stops the browser focusing the box, and arrow keys need it focused
  box.value?.focus({ preventScroll: true })
  emit('select')
  const { x, y, width, height } = props.item
  drag = { mode, startX: event.clientX, startY: event.clientY, x, y, width, height }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!drag)
    return
  const dx = (event.clientX - drag.startX) / props.scale
  const dy = (event.clientY - drag.startY) / props.scale
  if (drag.mode === 'move') {
    emit('update', {
      x: clamp(drag.x + dx, 0, props.pageWidth - drag.width),
      y: clamp(drag.y + dy, 0, props.pageHeight - drag.height),
    })
    return
  }
  // Resize from a corner, with the opposite corner fixed, staying on the page
  const sx = drag.mode.includes('e') ? 1 : -1
  const sy = drag.mode.includes('s') ? 1 : -1
  const anchorX = sx > 0 ? drag.x : drag.x + drag.width
  const anchorY = sy > 0 ? drag.y : drag.y + drag.height
  const roomX = sx > 0 ? props.pageWidth - anchorX : anchorX
  const roomY = sy > 0 ? props.pageHeight - anchorY : anchorY
  if (!props.keepAspect) {
    const width = clamp(drag.width + sx * dx, MIN_SIZE, roomX)
    const height = clamp(drag.height + sy * dy, MIN_SIZE, roomY)
    emit('update', { x: sx > 0 ? anchorX : anchorX - width, y: sy > 0 ? anchorY : anchorY - height, width, height })
    return
  }
  const aspect = drag.width / drag.height
  let width = Math.max(drag.width + sx * dx, (drag.height + sy * dy) * aspect, MIN_SIZE * aspect)
  width = Math.min(width, roomX, roomY * aspect)
  const height = width / aspect
  emit('update', { x: sx > 0 ? anchorX : anchorX - width, y: sy > 0 ? anchorY : anchorY - height, width, height })
}

function onPointerUp() {
  drag = null
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    emit('remove')
    return
  }
  const step = event.shiftKey ? 10 : 1
  const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
  const move = moves[event.key]
  if (!move)
    return
  event.preventDefault()
  emit('update', {
    x: clamp(props.item.x + move[0], 0, props.pageWidth - props.item.width),
    y: clamp(props.item.y + move[1], 0, props.pageHeight - props.item.height),
  })
}
</script>

<template>
  <div
    ref="box"
    class="group absolute cursor-move touch-none outline-none select-none"
    :class="selected ? 'ring-primary ring-2' : 'hover:ring-primary/50 hover:ring-1'"
    :style="style"
    tabindex="0"
    role="button"
    :aria-label="t('{label}. Drag or use the arrow keys to move it, Delete to remove it.', { label })"
    :aria-pressed="selected"
    @pointerdown="onPointerDown($event, 'move')"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @keydown="onKeydown"
    @focus="emit('select')"
    @dblclick="emit('edit')"
  >
    <slot />

    <template v-if="selected">
      <button
        type="button"
        class="bg-background absolute -top-9 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full border shadow"
        :aria-label="t('Remove')"
        @pointerdown.stop
        @click.stop="emit('remove')"
      >
        <X class="size-3.5" />
      </button>
      <div
        v-for="handle in CORNERS"
        :key="handle.corner"
        class="absolute size-5 pointer-coarse:size-8"
        :class="[handle.place, handle.cursor]"
        aria-hidden="true"
        @pointerdown="onPointerDown($event, handle.corner)"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <span class="bg-primary absolute size-3 rounded-sm border-2 border-white shadow" :class="handle.dot" />
      </div>
    </template>
  </div>
</template>
