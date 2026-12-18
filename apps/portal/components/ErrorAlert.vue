<script setup lang="ts">
import { CircleExclamationPoint, X } from '@lucide/vue'
import { t } from '@/lib/i18n'

defineProps<{ message: string }>()
defineEmits<{ dismiss: [] }>()
</script>

<template>
  <div
    role="alert"
    class="border-destructive/40 bg-destructive/5 text-destructive flex items-start gap-2 rounded-lg border p-3 text-sm"
  >
    <CircleExclamationPoint class="mt-0.5 size-4 shrink-0" />
    <span class="flex-1">{{ message }}</span>
    <button class="opacity-70 hover:opacity-100" :aria-label="t('Dismiss')" @click="$emit('dismiss')">
      <X class="size-4" />
    </button>
  </div>
</template>
