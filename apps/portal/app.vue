<script setup lang="ts">
useHead({
  titleTemplate: title => (title ? `${title} · Filekit` : 'Filekit'),
})
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
