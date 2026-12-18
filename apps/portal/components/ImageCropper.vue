<script setup lang="ts">
import { t } from '@/lib/i18n'
import type { CropRect } from '@/lib/imageCrop'

// A crop box over an image: drag it to move, drag its edges or corners to
// resize, or use the arrow keys (Shift = 10 px steps, Alt = resize). The box is
// in the image's own pixels, whatever size it's shown at.

const props = defineProps<{
  src: string
  /** The image's size in pixels (the box is in these units) */
  width: number
  height: number
  /** Width ÷ height to keep, or null for any shape */
  aspect: number | null
}>()

const rect = defineModel<CropRect>({ required: true })

type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const CURSORS: Record<Handle, string> = {
  n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
  ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize',
}
const MIN = 8 // smallest crop, in image pixels

const frame = ref<HTMLElement | null>(null)
let drag: { handle: Handle | 'move', startX: number, startY: number, start: CropRect, scale: number } | null = null

const percent = (value: number, total: number) => `${(value / total) * 100}%`
const boxStyle = computed(() => ({
  left: percent(rect.value.x, props.width),
  top: percent(rect.value.y, props.height),
  width: percent(rect.value.width, props.width),
  height: percent(rect.value.height, props.height),
}))

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function moved(start: CropRect, dx: number, dy: number): CropRect {
  return {
    ...start,
    x: clamp(start.x + dx, 0, props.width - start.width),
    y: clamp(start.y + dy, 0, props.height - start.height),
  }
}

function resized(handle: Handle, start: CropRect, dx: number, dy: number): CropRect {
  const W = props.width
  const H = props.height
  let left = start.x
  let top = start.y
  let right = start.x + start.width
  let bottom = start.y + start.height
  if (handle.includes('w'))
    left = clamp(left + dx, 0, right - MIN)
  if (handle.includes('e'))
    right = clamp(right + dx, left + MIN, W)
  if (handle.includes('n'))
    top = clamp(top + dy, 0, bottom - MIN)
  if (handle.includes('s'))
    bottom = clamp(bottom + dy, top + MIN, H)

  const aspect = props.aspect
  if (aspect) {
    let w = right - left
    let h = bottom - top
    if (handle.length === 2) {
      // Corner: follow whichever side moved more, keep the opposite corner still
      if (w / aspect >= h)
        h = w / aspect
      else
        w = h * aspect
      const roomW = handle.includes('w') ? right : W - left
      const roomH = handle.includes('n') ? bottom : H - top
      if (w > roomW) {
        w = roomW
        h = w / aspect
      }
      if (h > roomH) {
        h = roomH
        w = h * aspect
      }
      if (handle.includes('w'))
        left = right - w
      else
        right = left + w
      if (handle.includes('n'))
        top = bottom - h
      else
        bottom = top + h
    }
    else if (handle === 'e' || handle === 'w') {
      // Side: the other dimension follows, centred where it was
      const cy = start.y + start.height / 2
      h = w / aspect
      const room = 2 * Math.min(cy, H - cy)
      if (h > room) {
        h = room
        w = h * aspect
        if (handle === 'w')
          left = right - w
        else
          right = left + w
      }
      top = cy - h / 2
      bottom = cy + h / 2
    }
    else {
      const cx = start.x + start.width / 2
      w = h * aspect
      const room = 2 * Math.min(cx, W - cx)
      if (w > room) {
        w = room
        h = w / aspect
        if (handle === 'n')
          top = bottom - h
        else
          bottom = top + h
      }
      left = cx - w / 2
      right = cx + w / 2
    }
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function onPointerDown(event: PointerEvent, handle: Handle | 'move') {
  if (!frame.value || event.button !== 0)
    return
  event.preventDefault()
  event.stopPropagation()
  const bounds = frame.value.getBoundingClientRect()
  drag = { handle, startX: event.clientX, startY: event.clientY, start: { ...rect.value }, scale: props.width / bounds.width }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!drag)
    return
  const dx = (event.clientX - drag.startX) * drag.scale
  const dy = (event.clientY - drag.startY) * drag.scale
  rect.value = drag.handle === 'move' ? moved(drag.start, dx, dy) : resized(drag.handle, drag.start, dx, dy)
}

function onPointerUp() {
  drag = null
}

function onKeydown(event: KeyboardEvent) {
  const step = event.shiftKey ? 10 : 1
  const delta: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
  }
  const d = delta[event.key]
  if (!d)
    return
  event.preventDefault()
  // Alt + arrows resize from the bottom-right corner; arrows alone move the box
  rect.value = event.altKey ? resized('se', rect.value, d[0], d[1]) : moved(rect.value, d[0], d[1])
}

function handleStyle(handle: Handle) {
  const x = handle.includes('w') ? '0%' : handle.includes('e') ? '100%' : '50%'
  const y = handle.includes('n') ? '0%' : handle.includes('s') ? '100%' : '50%'
  return { left: x, top: y, cursor: CURSORS[handle] }
}
</script>

<template>
  <div ref="frame" class="relative mx-auto w-fit touch-none select-none">
    <img :src="src" alt="" draggable="false" class="block max-h-[34rem] max-w-full">
    <!-- Darkens everything outside the box; clipped to the image (the handles aren't) -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div class="absolute" :style="{ ...boxStyle, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.55)' }" />
    </div>
    <div
      class="absolute cursor-move outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      :style="boxStyle"
      tabindex="0"
      role="slider"
      :aria-label="t('Crop area. Arrow keys move it; Alt and arrow keys resize it.')"
      :aria-valuetext="t('{width} by {height} pixels, at {x}, {y}', { width: Math.round(rect.width), height: Math.round(rect.height), x: Math.round(rect.x), y: Math.round(rect.y) })"
      @pointerdown="onPointerDown($event, 'move')"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @keydown="onKeydown"
    >
      <!-- Rule of thirds -->
      <div class="pointer-events-none absolute inset-0 border border-white/90">
        <div class="absolute inset-y-0 left-1/3 w-px bg-white/40" />
        <div class="absolute inset-y-0 left-2/3 w-px bg-white/40" />
        <div class="absolute inset-x-0 top-1/3 h-px bg-white/40" />
        <div class="absolute inset-x-0 top-2/3 h-px bg-white/40" />
      </div>
      <div
        v-for="handle in HANDLES"
        :key="handle"
        class="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
        :style="handleStyle(handle)"
        @pointerdown="onPointerDown($event, handle)"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <span class="size-3 rounded-sm border border-neutral-500 bg-white shadow" />
      </div>
    </div>
  </div>
</template>
