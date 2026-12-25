<script setup lang="ts">
import { UserRound } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/image/passport-photo')
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">{{ t('Image') }}</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <UserRound class="size-7" />
        {{ t('Passport Photo Maker') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Make a passport photo from any photo of you, for free. Choose your country: the background is replaced and the photo is cropped so your head is the official size. Then download it for an online application.') }}
      </p>
    </header>

    <PassportPhotoTool />

    <RelatedTools :tools="['/image/remove-background', '/image/crop', '/image/resize', '/image/compress']" />
  </div>
</template>
