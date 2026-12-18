<script setup lang="ts">
import { locale, LOCALES } from '@/lib/i18n'

const language = LOCALES.find(l => l.code === locale())!

useHead({
  htmlAttrs: { lang: language.tag },
  titleTemplate: title => (title ? `${title} · Filekit` : 'Filekit'),
})
useSeoMeta({ ogLocale: language.og })
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
