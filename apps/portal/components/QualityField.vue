<script setup lang="ts">
import { t } from '@/lib/i18n'

// JPG / WebP quality, as a percentage

withDefaults(defineProps<{
  disabled?: boolean
  hint?: string
}>(), {
  hint: () => t('Lower quality makes smaller files.'),
})

const model = defineModel<number>({ required: true })
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between">
      <label for="quality" class="text-sm font-semibold">{{ t('Quality') }}</label>
      <span class="text-sm tabular-nums">{{ model }}%</span>
    </div>
    <input
      id="quality"
      v-model.number="model"
      type="range"
      min="10"
      max="100"
      step="5"
      :disabled="disabled"
      class="accent-primary w-full disabled:opacity-50"
    >
    <p class="text-muted-foreground text-xs">{{ hint }}</p>
  </div>
</template>
