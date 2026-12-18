<script setup lang="ts">
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { localePath, t } from '@/lib/i18n'
import { navigation } from '@/lib/navigation'

useHomeSeo()
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-10">
    <section class="space-y-3 text-center">
      <h1 class="text-4xl font-bold tracking-tight">{{ t('Free online tools for images and PDFs') }}</h1>
      <p class="text-muted-foreground text-lg">
        {{ t('Extract text from images and PDFs, convert images to PDF and more. Nothing to install: it all works in your browser.') }}
      </p>
    </section>

    <section v-for="group in navigation" :key="group.title" class="space-y-4">
      <h2 class="flex items-center gap-2 text-xl font-semibold">
        <component :is="group.icon" class="size-5" />
        {{ t(group.title) }}
      </h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <NuxtLink v-for="item in group.items" :key="item.to" :to="localePath(item.to)" class="group">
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
      </div>
    </section>
  </div>
</template>
