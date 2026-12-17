<script setup lang="ts">
import { X } from '@lucide/vue'
import type { PlacedItem } from '@/lib/pdfSign'
import { TEXT_SIZE_RATIO } from '@/lib/pdfSign'

// A signature or text box on a page: drag to move, drag the corner to resize
// (keeping its shape), arrow keys to nudge, Delete to remove. Positions are in
// PDF points; `scale` is screen pixels per point.

const props = defineProps<{
  item: PlacedItem
  pageWidth: number
  pageHeight: number
  scale: number
  selected: boolean
  imageUrl?: string
}>()

const emit = defineEmits<{
  update: [change: Partial<Pick<PlacedItem, 'x' | 'y' | 'width' | 'height'>>]
  select: []
  remove: []
}>()

const MIN_HEIGHT = 6 // points
const box = ref<HTMLElement | null>(null)
type Corner = 'nw' | 'ne' | 'sw' | 'se'
const CORNERS: { corner: Corner, place: string, cursor: string }[] = [
  { corner: 'nw', place: '-top-3 -left-3', cursor: 'cursor-nwse-resize' },
  { corner: 'ne', place: '-top-3 -right-3', cursor: 'cursor-nesw-resize' },
  { corner: 'sw', place: '-bottom-3 -left-3', cursor: 'cursor-nesw-resize' },
  { corner: 'se', place: '-bottom-3 -right-3', cursor: 'cursor-nwse-resize' },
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
  // Resize from a corner, keeping the shape, the opposite corner fixed, and staying on the page
  const sx = drag.mode.includes('e') ? 1 : -1
  const sy = drag.mode.includes('s') ? 1 : -1
  const anchorX = sx > 0 ? drag.x : drag.x + drag.width
  const anchorY = sy > 0 ? drag.y : drag.y + drag.height
  const aspect = drag.width / drag.height
  let width = Math.max(drag.width + sx * dx, (drag.height + sy * dy) * aspect, MIN_HEIGHT * aspect)
  width = Math.min(width, sx > 0 ? props.pageWidth - anchorX : anchorX, (sy > 0 ? props.pageHeight - anchorY : anchorY) * aspect)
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
    :aria-label="item.kind === 'signature' ? 'Signature. Drag or use the arrow keys to move it, Delete to remove it.' : `Text: ${item.text}. Drag or use the arrow keys to move it, Delete to remove it.`"
    :aria-pressed="selected"
    @pointerdown="onPointerDown($event, 'move')"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @keydown="onKeydown"
    @focus="emit('select')"
  >
    <img v-if="item.kind === 'signature'" :src="imageUrl" alt="" draggable="false" class="pointer-events-none size-full">
    <span
      v-else
      class="pointer-events-none absolute inset-x-0 bottom-0 overflow-visible leading-none whitespace-nowrap"
      :style="{
        fontSize: `${item.height * TEXT_SIZE_RATIO * scale}px`,
        color: item.color,
        fontFamily: 'Helvetica, Arial, sans-serif',
        paddingBottom: `${item.height * 0.22 * scale - item.height * TEXT_SIZE_RATIO * scale * 0.2}px`,
      }"
    >{{ item.text }}</span>

    <template v-if="selected">
      <button
        type="button"
        class="bg-background absolute -top-9 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full border shadow"
        aria-label="Remove"
        @pointerdown.stop
        @click.stop="emit('remove')"
      >
        <X class="size-3.5" />
      </button>
      <div
        v-for="handle in CORNERS"
        :key="handle.corner"
        class="absolute flex size-6 items-center justify-center pointer-coarse:size-9 pointer-coarse:-m-1.5"
        :class="[handle.place, handle.cursor]"
        aria-hidden="true"
        @pointerdown="onPointerDown($event, handle.corner)"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <span class="bg-primary size-3 rounded-sm border-2 border-white shadow" />
      </div>
    </template>
  </div>
</template>
