<script setup lang="ts">
import { Globe } from '@lucide/vue'
import { locale, localePath, LOCALES, splitPath } from '@/lib/i18n'

// Links to the same page in the other languages, each named in its own language.
// Plain links: switching loads the page again (see plugins/i18n.ts).

const route = useRoute()
const others = computed(() => {
  const { path } = splitPath(route.path)
  return LOCALES.filter(l => l.code !== locale()).map(l => ({ ...l, href: localePath(path, l.code) }))
})
</script>

<template>
  <div class="flex items-center gap-3">
    <a
      v-for="item in others"
      :key="item.code"
      :href="item.href"
      :hreflang="item.tag"
      :lang="item.tag"
      class="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm transition-colors"
    >
      <Globe class="size-4" aria-hidden="true" />
      {{ item.name }}
    </a>
  </div>
</template>
