<script setup lang="ts">
import { FileSearch, Search, X } from '@lucide/vue'
import { localePath, t } from '@/lib/i18n'
import { navigation, withIcon } from '@/lib/navigation'
import { OPEN_ANY_FILE, searchTools } from '@/lib/toolSearch'

useHomeSeo()

const query = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const searching = computed(() => query.value.trim() !== '')
const results = computed(() => searchTools(query.value).map(withIcon))
const openAnyFile = withIcon(OPEN_ANY_FILE)
const found = computed(() => results.value.length === 1 ? t('1 tool found') : t('{count} tools found', { count: results.value.length }))

// What was typed before the page was ready (it's plain HTML until then)
onMounted(() => {
  query.value = inputRef.value?.value ?? ''
})

function clear() {
  query.value = ''
  inputRef.value?.focus()
}

async function openFirst() {
  if (results.value[0])
    await navigateTo(localePath(results.value[0].to))
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-10">
    <section class="space-y-3 text-center">
      <h1 class="text-4xl font-bold tracking-tight text-balance">{{ t('Free online tools for PDF, Word, Excel and images') }}</h1>
      <p class="text-muted-foreground text-lg text-balance">
        {{ t('Convert, merge, compress, edit and sign your files in a few clicks. No sign-up, no watermarks and nothing to install.') }}
      </p>
      <form role="search" class="relative mx-auto mt-6 max-w-xl" @submit.prevent="openFirst">
        <Search class="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" aria-hidden="true" />
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          :aria-label="t('Search tools')"
          :placeholder="t('What do you want to do?')"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="search"
          class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-12 w-full rounded-xl border bg-transparent px-12 text-base shadow-xs outline-none focus-visible:ring-3"
          @keydown.esc="clear"
        >
        <button
          v-if="query"
          type="button"
          class="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1.5"
          :aria-label="t('Clear')"
          @click="clear"
        >
          <X class="size-4" />
        </button>
      </form>
    </section>

    <section v-if="searching" class="space-y-4">
      <p v-if="results.length" class="text-muted-foreground text-sm" role="status">{{ found }}</p>
      <NoToolsFound v-else :query="query" />
      <div class="grid gap-4 sm:grid-cols-2">
        <ToolCard v-for="item in results" :key="item.to" :item="item" />
      </div>
    </section>

    <template v-else>
      <section class="space-y-4">
        <h2 class="flex items-center gap-2 text-xl font-semibold">
          <FileSearch class="size-5" />
          {{ t('Can\'t open a file?') }}
        </h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <ToolCard :item="openAnyFile" />
        </div>
      </section>
      <section v-for="group in navigation" :key="group.title" class="space-y-4">
        <h2 class="flex items-center gap-2 text-xl font-semibold">
          <component :is="group.icon" class="size-5" />
          {{ t(group.title) }}
        </h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <ToolCard v-for="item in group.items" :key="item.to" :item="item" />
        </div>
      </section>
    </template>
  </div>
</template>
