<script setup lang="ts">
import { Scissors } from '@lucide/vue'
import type { OptionGroup } from '@/components/OptionPicker.vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/split')

const config = useRuntimeConfig()

const MODES: OptionGroup = {
  name: 'mode',
  label: t('How to split'),
  options: [
    { value: 'each', label: t('Every page'), hint: t('Each page becomes its own PDF (in a ZIP)') },
    { value: 'ranges', label: t('By page ranges'), hint: t('Each range you enter becomes its own PDF (in a ZIP)') },
    { value: 'extract', label: t('Extract pages'), hint: t('The pages you enter are saved as one new PDF') },
  ],
}

const mode = ref('each')
const ranges = ref('')

const needsRanges = computed(() => mode.value !== 'each')
const fields = computed(() => ({ mode: mode.value, ranges: needsRanges.value ? ranges.value : '' }))
const isPdf = computed(() => mode.value === 'extract')
const suffix = computed(() => ({ each: '-pages', ranges: '-split', extract: '-extract' })[mode.value] ?? '')
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Scissors class="size-7" />
        {{ t('Split PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Save every page of a PDF as a separate file, split it into page ranges, or pull out just the pages you need. Pages are copied as they are, with no loss of quality.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/pdf/split"
      :accept="['application/pdf']"
      :hint="t('PDF · up to 50 MB')"
      :fields="fields"
      :can-convert="!needsRanges || !!ranges.trim()"
      :result-extension="isPdf ? 'pdf' : 'zip'"
      :result-label="isPdf ? 'PDF' : 'ZIP'"
      :file-name-suffix="suffix"
      :action-label="isPdf ? t('Extract pages') : t('Split PDF')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Splitting…')"
    >
      <template #default="{ disabled }">
        <OptionPicker v-model="mode" :group="MODES" :disabled="disabled" />
        <div v-if="needsRanges" class="space-y-2">
          <label for="ranges" class="text-sm font-semibold">{{ t('Pages') }}</label>
          <input
            id="ranges"
            v-model="ranges"
            type="text"
            inputmode="numeric"
            placeholder="e.g. 1-3, 5, 8-"
            :disabled="disabled"
            class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
          >
          <p class="text-muted-foreground text-xs">
            {{ t('Separate with commas. "8-" means page 8 to the end.') }}
          </p>
        </div>
      </template>
    </FileConvertTool>
  </div>
</template>
