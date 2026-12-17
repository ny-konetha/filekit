<script setup lang="ts">
// A row of colour buttons; `label` names the row for screen readers.

defineProps<{
  colors: { label: string, css: string }[]
  label: string
}>()

const model = defineModel<string>({ required: true })
</script>

<template>
  <div class="flex flex-wrap items-center gap-2" role="radiogroup" :aria-label="label">
    <button
      v-for="color in colors"
      :key="color.css"
      type="button"
      role="radio"
      class="size-6 rounded-full border transition-shadow"
      :class="model === color.css ? 'ring-primary ring-2 ring-offset-2' : 'border-black/15'"
      :style="{ backgroundColor: color.css }"
      :aria-label="color.label"
      :aria-checked="model === color.css"
      @click="model = color.css"
    />
  </div>
</template>
