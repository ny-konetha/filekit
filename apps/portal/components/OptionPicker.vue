<script setup lang="ts">
// A set of choices shown as radio cards, e.g. the page size of a PDF.

export interface ToolOption {
  value: string
  label: string
  hint: string
}

// Choices sent to the API as one form field, e.g. { name: 'page_size', ... }.
// The first option is the default.
export interface OptionGroup {
  name: string
  label: string
  options: ToolOption[]
}

defineProps<{
  group: OptionGroup
  disabled?: boolean
}>()

const model = defineModel<string>({ required: true })
</script>

<template>
  <div class="space-y-2">
    <h3 :id="`option-${group.name}`" class="text-sm font-semibold">{{ group.label }}</h3>
    <div role="radiogroup" :aria-labelledby="`option-${group.name}`" class="space-y-2">
      <button
        v-for="option in group.options"
        :key="option.value"
        type="button"
        role="radio"
        :aria-checked="model === option.value"
        :disabled="disabled"
        class="w-full rounded-md border p-3 text-left text-sm transition-colors disabled:opacity-50"
        :class="model === option.value ? 'border-primary bg-accent' : 'hover:bg-accent/50'"
        @click="model = option.value"
      >
        <div class="font-medium">{{ option.label }}</div>
        <div class="text-muted-foreground text-xs">{{ option.hint }}</div>
      </button>
    </div>
  </div>
</template>
