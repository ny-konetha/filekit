<script setup lang="ts">
import { splitPath } from '@/lib/i18n'
import { tools } from '@/lib/tools'

const route = useRoute()
// Tool pages get their FAQ under the tool
const toolPath = computed(() => {
  const path = splitPath(route.path).path
  return tools.some(tool => tool.to === path) ? path : null
})
</script>

<template>
  <div class="flex min-h-svh flex-col">
    <AppNavbar />
    <main class="container mx-auto flex-1 px-4 py-10">
      <slot />
      <ToolFaq v-if="toolPath" :key="toolPath" :path="toolPath" />
    </main>
    <AppFooter />
  </div>
</template>
