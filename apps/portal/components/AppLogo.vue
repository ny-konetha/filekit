<script setup lang="ts">
import { localePath, t } from '@/lib/i18n'
</script>

<template>
  <NuxtLink :to="localePath('/')" class="flex items-center gap-2 font-semibold tracking-tight" :aria-label="t('Filekit home')">
    <span class="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M15.5 4H14a3 3 0 0 0-3 3v13" />
        <path d="M7 10h8" />
      </svg>
    </span>
    <span class="text-lg">Filekit</span>
  </NuxtLink>
</template>
