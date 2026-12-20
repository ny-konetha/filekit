<script setup lang="ts">
import { t } from '@/lib/i18n'
import { withIcon } from '@/lib/navigation'
import { findTool } from '@/lib/tools'

// Links to tools people often need before or after this one

const props = defineProps<{ tools: string[] }>()

const items = props.tools.map(path => withIcon(findTool(path)))
</script>

<template>
  <section aria-labelledby="related-heading" class="mx-auto mt-16 max-w-3xl">
    <h2 id="related-heading" class="mb-4 text-xl font-semibold tracking-tight">{{ t('Related tools') }}</h2>
    <div class="grid gap-4 sm:grid-cols-2">
      <ToolCard v-for="item in items" :key="item.to" :item="item" />
    </div>
  </section>
</template>
