<script setup lang="ts">
import { Search } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { Button } from '@/components/ui/button'
import { localePath, t } from '@/lib/i18n'
import { navigation, withIcon } from '@/lib/navigation'
import { searchTools } from '@/lib/toolSearch'

// The search button in the navbar: type, choose with the arrow keys, Enter to open.
// Ctrl+K (⌘K) opens it too.

const open = ref(false)
const query = ref('')
const active = ref(0)
const listRef = ref<HTMLElement | null>(null)

const all = navigation.flatMap(group => group.items)
const results = computed(() => query.value.trim() ? searchTools(query.value).map(withIcon) : all)

watch(query, () => {
  active.value = 0
  listRef.value?.scrollTo({ top: 0 })
})
watch(open, () => {
  query.value = ''
  active.value = 0
})

function move(step: number) {
  const count = results.value.length
  if (!count)
    return
  active.value = (active.value + step + count) % count
  nextTick(() => listRef.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }))
}

async function openActive() {
  const tool = results.value[active.value]
  if (!tool)
    return
  open.value = false
  await navigateTo(localePath(tool.to))
}

useEventListener('keydown', (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open.value = !open.value
  }
})
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger as-child>
      <Button variant="ghost" size="sm" class="text-muted-foreground" :aria-label="t('Search tools')">
        <Search />
        <span class="hidden sm:inline">{{ t('Search tools') }}</span>
      </Button>
    </DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-black/50" />
      <DialogContent class="bg-background fixed top-4 left-1/2 z-50 flex max-h-[min(32rem,calc(100dvh-2rem))] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 flex-col overflow-hidden rounded-xl border shadow-lg outline-none sm:top-24 sm:max-h-[min(32rem,calc(100dvh-8rem))]">
        <DialogTitle class="sr-only">{{ t('Search tools') }}</DialogTitle>
        <DialogDescription class="sr-only">{{ t('Find a tool by name or by what you want to do') }}</DialogDescription>
        <div class="flex items-center gap-2 border-b px-4">
          <Search class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          <!-- 16px on phones: iOS zooms in on smaller fields -->
          <input
            v-model="query"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="tool-search-results"
            :aria-activedescendant="results.length ? `tool-search-${active}` : undefined"
            :aria-label="t('Search tools')"
            :placeholder="t('What do you want to do?')"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="go"
            class="placeholder:text-muted-foreground h-12 w-full bg-transparent text-base outline-none sm:text-sm"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="openActive"
          >
        </div>
        <div id="tool-search-results" ref="listRef" role="listbox" :aria-label="t('Search tools')" class="overflow-y-auto p-2">
          <NuxtLink
            v-for="(item, i) in results"
            :id="`tool-search-${i}`"
            :key="item.to"
            :to="localePath(item.to)"
            role="option"
            tabindex="-1"
            :aria-selected="i === active"
            class="flex items-start gap-3 rounded-md p-2 text-sm"
            :class="i === active && 'bg-accent'"
            @mousemove="active = i"
            @click="open = false"
          >
            <component :is="item.icon" class="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span class="min-w-0">
              <span class="block font-medium">{{ t(item.title) }}</span>
              <span class="text-muted-foreground block truncate text-xs">{{ t(item.description) }}</span>
            </span>
          </NuxtLink>
        </div>
        <NoToolsFound v-if="!results.length" :query="query" class="px-4 pb-8" />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
