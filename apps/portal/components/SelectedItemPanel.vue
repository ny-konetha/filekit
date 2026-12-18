<script setup lang="ts">
import type { PageOverlay } from '@/composables/usePageOverlay'
import { Copy, Minus, Plus, Trash2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { t } from '@/lib/i18n'

// Controls for the item selected on the page: the tool's own (the slot), an
// optional size slider, copying it to every page, and removing it.

defineProps<{
  editor: PageOverlay
  title: string
  /** Show the size slider (things that keep their shape) */
  sizable?: boolean
  hint?: string
}>()
</script>

<template>
  <Card v-if="editor.selected">
    <CardContent class="space-y-3">
      <h3 class="text-sm font-semibold">{{ title }}</h3>
      <slot />
      <div v-if="sizable" class="space-y-1.5">
        <div class="flex items-center justify-between text-sm">
          <label for="item-size">{{ t('Size') }}</label>
          <span class="text-muted-foreground tabular-nums">{{ t('{sizePercent}% of page width', { sizePercent: editor.sizePercent }) }}</span>
        </div>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" :aria-label="t('Smaller')" @click="editor.resizeSelected(editor.sizePercent * 0.9)">
            <Minus />
          </Button>
          <input
            id="item-size"
            type="range"
            min="3"
            max="100"
            :value="editor.sizePercent"
            class="accent-primary min-w-0 flex-1"
            @input="editor.resizeSelected(Number(($event.target as HTMLInputElement).value))"
          >
          <Button variant="outline" size="icon-sm" :aria-label="t('Bigger')" @click="editor.resizeSelected(editor.sizePercent * 1.1)">
            <Plus />
          </Button>
        </div>
      </div>
      <p class="text-muted-foreground text-xs">{{ hint ?? t('Drag to move it, or drag a corner to resize it. Arrow keys move it too.') }}</p>
      <div class="flex gap-2">
        <Button v-if="editor.pageCount > 1" variant="outline" size="sm" class="flex-1" @click="editor.copyToAllPages">
          <Copy />
          {{ t('Copy to all pages') }}
        </Button>
        <Button variant="outline" size="sm" class="flex-1" @click="editor.removeItem(editor.selected.id)">
          <Trash2 />
          {{ t('Remove') }}
        </Button>
      </div>
    </CardContent>
  </Card>
</template>
