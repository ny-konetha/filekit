<script setup lang="ts">
import { t } from '@/lib/i18n'

defineProps<{ query: string }>()
</script>

<template>
  <div class="space-y-1 text-center text-sm" role="status">
    <p class="font-medium break-words">{{ t('No tools found for “{query}”.', { query: query.trim() }) }}</p>
    <p class="text-muted-foreground">{{ t('Try another word, such as “compress”, “sign” or “Word”.') }}</p>
  </div>
</template>
