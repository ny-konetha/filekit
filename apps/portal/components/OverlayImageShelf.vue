<script setup lang="ts">
import { t } from '@/lib/i18n'
import type { OverlayImage } from '@/lib/pdfOverlay'
import { Trash2 } from '@lucide/vue'

// Signatures and pictures already made: click one to put it on the page again.

defineProps<{
  images: OverlayImage[]
  pageNumber: number
  title: string
  /** "signature" or "picture", for screen readers */
  noun: string
}>()

const emit = defineEmits<{
  place: [image: OverlayImage]
  delete: [image: OverlayImage]
}>()
</script>

<template>
  <div v-if="images.length" class="space-y-2">
    <h3 class="text-sm font-semibold">{{ title }}</h3>
    <p class="text-muted-foreground text-xs">{{ t('Click one to add it to page {pageNumber} again.', { pageNumber }) }}</p>
    <div class="grid grid-cols-2 gap-2">
      <div v-for="image in images" :key="image.id" class="group relative">
        <button
          type="button"
          class="hover:border-primary flex h-16 w-full items-center justify-center rounded-md border bg-white p-2"
          :aria-label="t('Add this {noun} to page {pageNumber}', { noun, pageNumber })"
          @click="emit('place', image)"
        >
          <img :src="image.url" alt="" class="max-h-full max-w-full">
        </button>
        <button
          type="button"
          class="bg-background absolute -top-2 -right-2 hidden size-6 items-center justify-center rounded-full border shadow group-hover:flex focus-visible:flex pointer-coarse:flex"
          :aria-label="t('Delete this {noun}', { noun })"
          @click="emit('delete', image)"
        >
          <Trash2 class="size-3" />
        </button>
      </div>
    </div>
  </div>
</template>
