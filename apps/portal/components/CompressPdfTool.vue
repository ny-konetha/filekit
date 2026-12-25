<script setup lang="ts">
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

// Compress PDF and Compress PDF to a Size: a compression level, or the largest
// size wanted (an upload form's limit). The API then shrinks images only as
// much as needed; if the PDF can't get that small, FileConvertTool says so.

const props = withDefaults(defineProps<{
  /** Start with "Specific size" chosen */
  sizeFirst?: boolean
}>(), { sizeFirst: false })

const config = useRuntimeConfig()

// Kept in step with MIN_TARGET_BYTES and MAX_TARGET_BYTES in api-convert
const MIN_KB = 10
const MAX_KB = 50 * 1024
const PRESETS_KB = [100, 200, 500, 1024, 2048]
const UNITS = ['KB', 'MB'] as const

const SIZE: OptionGroup['options'][number] = {
  value: 'size',
  label: t('Specific size'),
  hint: t('As small as an upload form asks for, such as 100 KB, with the best quality that fits'),
}
const LEVELS: OptionGroup = {
  name: 'level',
  label: t('Compression'),
  options: [
    ...(props.sizeFirst ? [SIZE] : []),
    { value: 'recommended', label: t('Recommended'), hint: t('Much smaller, still sharp on screen and for printing (150 DPI images)') },
    { value: 'strong', label: t('Strong'), hint: t('Smallest file, for email and the web (96 DPI images)') },
    { value: 'lossless', label: t('Lossless'), hint: t('Exactly the same quality; saves less') },
    ...(props.sizeFirst ? [] : [SIZE]),
  ],
}

const level = ref(LEVELS.options[0]!.value)
const preset = ref<number | 'other'>(100)
const otherSize = ref('')
const otherUnit = ref<'KB' | 'MB'>('KB')

const targetKb = computed(() => {
  if (preset.value !== 'other')
    return preset.value
  const value = Number(otherSize.value.replace(',', '.'))
  if (!otherSize.value.trim() || !Number.isFinite(value))
    return null
  return Math.floor(otherUnit.value === 'MB' ? value * 1024 : value)
})
const targetValid = computed(() => targetKb.value !== null && targetKb.value >= MIN_KB && targetKb.value <= MAX_KB)

const fields = computed((): Record<string, string> =>
  level.value === 'size' ? { target_kb: String(targetKb.value ?? '') } : { level: level.value },
)

function presetLabel(kb: number) {
  return kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`
}
</script>

<template>
  <FileConvertTool
    :base-url="config.public.apiConvertUrl"
    endpoint="/pdf/compress"
    :accept="['application/pdf']"
    :hint="t('PDF · up to 50 MB')"
    :fields="fields"
    :can-convert="level !== 'size' || targetValid"
    :target-size="level === 'size' && targetValid ? targetKb! * 1024 : undefined"
    result-extension="pdf"
    result-label="PDF"
    file-name-suffix="-compressed"
    :action-label="t('Compress PDF')"
    :new-file-label="t('New PDF')"
    :busy-label="t('Compressing…')"
    show-saving
  >
    <template #default="{ disabled }">
      <OptionPicker v-model="level" :group="LEVELS" :disabled="disabled" />

      <div v-if="level === 'size'" class="space-y-2">
        <h3 id="target-size" class="text-sm font-semibold">{{ t('Largest file size') }}</h3>
        <div role="radiogroup" aria-labelledby="target-size" class="flex flex-wrap gap-2">
          <button
            v-for="kb in PRESETS_KB"
            :key="kb"
            type="button"
            role="radio"
            :aria-checked="preset === kb"
            :disabled="disabled"
            class="rounded-md border px-3 py-1.5 text-sm font-medium tabular-nums transition-colors disabled:opacity-50"
            :class="preset === kb ? 'border-primary bg-accent' : 'hover:bg-accent/50'"
            @click="preset = kb"
          >
            {{ presetLabel(kb) }}
          </button>
          <button
            type="button"
            role="radio"
            :aria-checked="preset === 'other'"
            :disabled="disabled"
            class="rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50"
            :class="preset === 'other' ? 'border-primary bg-accent' : 'hover:bg-accent/50'"
            @click="preset = 'other'"
          >
            {{ t('Other') }}
          </button>
        </div>
        <div v-if="preset === 'other'" class="flex gap-2">
          <input
            v-model="otherSize"
            type="text"
            inputmode="decimal"
            :placeholder="t('e.g. 300')"
            :aria-label="t('Largest file size')"
            :disabled="disabled"
            class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-32 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
          >
          <select
            v-model="otherUnit"
            :aria-label="t('Unit')"
            :disabled="disabled"
            class="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
          >
            <option v-for="unit in UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
        <p v-if="preset === 'other' && otherSize.trim() && !targetValid" class="text-destructive text-xs">
          {{ t('Choose a size from {min} KB to {max} MB.', { min: MIN_KB, max: MAX_KB / 1024 }) }}
        </p>
      </div>
    </template>
  </FileConvertTool>
</template>
