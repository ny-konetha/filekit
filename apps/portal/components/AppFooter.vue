<script setup lang="ts">
import { localePath, t } from '@/lib/i18n'
import { navigation } from '@/lib/navigation'
import { openPages } from '@/lib/openPages'
import { guides, SITE_NAME, sitePages } from '@/lib/tools'

const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t">
    <div class="container mx-auto grid gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-5">
      <div class="space-y-3">
        <AppLogo class="inline-flex" />
        <p class="text-muted-foreground">
          {{ t('Free tools for PDF, Office files and images. No sign-up, no watermarks.') }}
        </p>
      </div>

      <nav v-for="group in navigation" :key="group.title" :aria-label="t('{title} tools', { title: t(group.title) })" class="space-y-3">
        <h2 class="font-semibold">{{ t('{title} tools', { title: t(group.title) }) }}</h2>
        <ul class="space-y-2">
          <li v-for="item in group.items" :key="item.to">
            <NuxtLink :to="localePath(item.to)" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ t(item.title) }}
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <nav :aria-label="t('About Filekit')" class="space-y-3">
        <h2 class="font-semibold">{{ SITE_NAME }}</h2>
        <ul class="space-y-2">
          <li v-for="page in sitePages" :key="page.to">
            <NuxtLink :to="localePath(page.to)" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ t(page.title) }}
            </NuxtLink>
          </li>
        </ul>
        <h2 class="pt-3 font-semibold">{{ t('Guides') }}</h2>
        <ul class="space-y-2">
          <li v-for="guide in guides" :key="guide.to">
            <NuxtLink :to="localePath(guide.to)" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ t(guide.title) }}
            </NuxtLink>
          </li>
        </ul>
        <h2 class="pt-3 font-semibold">{{ t('Can\'t open a file?') }}</h2>
        <ul class="space-y-2">
          <li>
            <NuxtLink :to="localePath('/open')" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ t('Open Any File') }}
            </NuxtLink>
          </li>
          <li v-for="item in openPages" :key="item.slug">
            <NuxtLink :to="localePath(`/open/${item.slug}`)" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ t(item.title) }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </div>
    <div class="border-t">
      <p class="text-muted-foreground container mx-auto px-4 py-4 text-xs">
        © {{ year }} {{ SITE_NAME }}
      </p>
    </div>
  </footer>
</template>
