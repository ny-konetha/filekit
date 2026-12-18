<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue'
import { t } from '@/lib/i18n'

// A password input with a show / hide button

defineProps<{
  id: string
  label: string
  placeholder?: string
  autocomplete?: string
  disabled?: boolean
  invalid?: boolean
}>()

const model = defineModel<string>({ required: true })
const visible = ref(false)
</script>

<template>
  <div class="space-y-1.5">
    <label :for="id" class="text-sm font-semibold">{{ label }}</label>
    <div class="relative">
      <input
        :id="id"
        v-model="model"
        :type="visible ? 'text' : 'password'"
        :placeholder="placeholder"
        :autocomplete="autocomplete ?? 'new-password'"
        :disabled="disabled"
        :aria-invalid="invalid || undefined"
        maxlength="128"
        class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive h-9 w-full rounded-md border bg-transparent pr-10 pl-3 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
      >
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-9 items-center justify-center"
        :aria-label="visible ? t('Hide password') : t('Show password')"
        :disabled="disabled"
        @click="visible = !visible"
      >
        <EyeOff v-if="visible" class="size-4" />
        <Eye v-else class="size-4" />
      </button>
    </div>
  </div>
</template>
