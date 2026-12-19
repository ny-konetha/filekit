<script setup lang="ts">
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { localePath, t } from '@/lib/i18n'
import type { NavItem } from '@/lib/navigation'

defineProps<{ item: NavItem }>()
</script>

<template>
  <NuxtLink :to="localePath(item.to)" class="group">
    <Card class="group-hover:border-primary/40 h-full transition-colors">
      <CardHeader>
        <CardTitle class="flex items-center gap-2">
          <component :is="item.icon" class="size-4" />
          {{ t(item.title) }}
        </CardTitle>
        <CardDescription>{{ t(item.description) }}</CardDescription>
      </CardHeader>
    </Card>
  </NuxtLink>
</template>
