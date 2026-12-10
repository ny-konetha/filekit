<script setup lang="ts">
import { navigation } from '@/lib/navigation'
import { SITE_NAME, sitePages } from '@/lib/tools'

const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t">
    <div class="container mx-auto grid gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <div class="space-y-3">
        <AppLogo class="inline-flex" />
        <p class="text-muted-foreground">
          Free tools for images and PDFs. No sign-up, no watermarks.
        </p>
      </div>

      <nav v-for="group in navigation" :key="group.title" :aria-label="`${group.title} tools`" class="space-y-3">
        <h2 class="font-semibold">{{ group.title }} tools</h2>
        <ul class="space-y-2">
          <li v-for="item in group.items" :key="item.to">
            <NuxtLink :to="item.to" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ item.title }}
            </NuxtLink>
          </li>
        </ul>
      </nav>

      <nav aria-label="About Filekit" class="space-y-3">
        <h2 class="font-semibold">{{ SITE_NAME }}</h2>
        <ul class="space-y-2">
          <li v-for="page in sitePages" :key="page.to">
            <NuxtLink :to="page.to" class="text-muted-foreground hover:text-foreground transition-colors">
              {{ page.title }}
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
