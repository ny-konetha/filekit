<script setup lang="ts">
import { CloudUpload } from '@lucide/vue'
import { useDropZone } from '@vueuse/core'
import { takeHandoff } from '@/lib/fileHandoff'
import { t } from '@/lib/i18n'

// Reusable file picker: drag & drop, click to browse, or paste.
// Single mode emits `select` with one file; `multiple` mode emits `selectMany`.
// A file sent from Open Any File (lib/fileHandoff.ts) is picked up as if dropped.
const props = withDefaults(defineProps<{
  accept: string[] // MIME types or extensions, e.g. ['image/png', 'image/jpeg', '.heic']; ['*'] for any file
  maxSize?: number // bytes, per file
  hint?: string
  disabled?: boolean
  multiple?: boolean
  compact?: boolean // smaller variant, e.g. an "add more" zone
}>(), {
  maxSize: 10 * 1024 * 1024,
})

const emit = defineEmits<{
  select: [file: File]
  selectMany: [files: File[]]
  error: [message: string]
}>()

const zoneRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${Number((bytes / 1024 / 1024).toFixed(1))} MB` : `${Math.ceil(bytes / 1024)} KB`
}

// Returns an error message, or null when the file is acceptable
function validate(file: File): string | null {
  // Extensions (".heic") match by name, for files the browser gives no MIME type
  const name = file.name.toLowerCase()
  const accepted = props.accept.some(type => type === '*' || (type.startsWith('.') ? name.endsWith(type) : type === file.type))
  if (!accepted)
    return t('Unsupported file type{type}.', { type: file.type ? ` (${file.type})` : '' })
  if (file.size > props.maxSize)
    return t('File is too large ({size}). Maximum is {max}.', { size: formatSize(file.size), max: formatSize(props.maxSize) })
  return null
}

function handleFiles(list: ArrayLike<File> | null | undefined) {
  const files = Array.from(list ?? [])
  if (!files.length || props.disabled)
    return

  if (!props.multiple) {
    const file = files[0]!
    const problem = validate(file)
    if (problem)
      emit('error', problem)
    else
      emit('select', file)
    return
  }

  const valid: File[] = []
  const rejected: string[] = []
  for (const file of files) {
    const problem = validate(file)
    if (problem)
      rejected.push(`${file.name}: ${problem}`)
    else
      valid.push(file)
  }
  if (rejected.length)
    emit('error', rejected.length === 1 ? rejected[0]! : t('{count} files were skipped. {reasons}', { count: rejected.length, reasons: rejected.join(' ') }))
  if (valid.length)
    emit('selectMany', valid)
}

const { isOverDropZone } = useDropZone(zoneRef, {
  multiple: true,
  onDrop: files => handleFiles(files),
})

function onInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  handleFiles(input.files)
  input.value = '' // allow re-selecting the same file
}

function openPicker() {
  if (!props.disabled)
    inputRef.value?.click()
}

// Paste an image/file from the clipboard anywhere on the page
function onPaste(event: ClipboardEvent) {
  const files = event.clipboardData?.files
  if (files?.length) {
    event.preventDefault()
    handleFiles(files)
  }
}
const route = useRoute()
onMounted(() => {
  window.addEventListener('paste', onPaste)
  const handed = takeHandoff(route.path)
  if (handed)
    nextTick(() => handleFiles(handed))
})
onBeforeUnmount(() => window.removeEventListener('paste', onPaste))
</script>

<template>
  <div
    ref="zoneRef"
    role="button"
    tabindex="0"
    :aria-disabled="disabled"
    class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    :class="[
      compact ? 'gap-2 p-4' : 'gap-3 p-10',
      isOverDropZone ? 'border-primary bg-accent' : 'border-border hover:border-primary/40 hover:bg-accent/40',
      disabled && 'pointer-events-none opacity-50',
    ]"
    @click="openPicker"
    @keydown.enter.prevent="openPicker"
    @keydown.space.prevent="openPicker"
  >
    <div class="bg-muted flex items-center justify-center rounded-full" :class="compact ? 'size-8' : 'size-12'">
      <CloudUpload class="text-muted-foreground" :class="compact ? 'size-4' : 'size-6'" />
    </div>
    <div class="space-y-1">
      <p class="font-medium" :class="compact && 'text-sm'">
        <template v-if="isOverDropZone">{{ t('Drop to upload') }}</template>
        <template v-else-if="multiple">{{ t('Drag & drop, paste, or click to choose files') }}</template>
        <template v-else>{{ t('Drag & drop, paste, or click to choose a file') }}</template>
      </p>
      <p v-if="hint" class="text-muted-foreground text-sm">{{ hint }}</p>
    </div>
    <input
      ref="inputRef"
      type="file"
      class="hidden"
      :accept="accept.includes('*') ? undefined : accept.join(',')"
      :multiple="multiple"
      @change="onInputChange"
    >
  </div>
</template>
