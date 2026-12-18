<script setup lang="ts">
import { LockOpen } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/unlock')

const config = useRuntimeConfig()

const password = ref('')
const fields = computed(() => ({ password: password.value }))
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <LockOpen class="size-7" />
        {{ t('Unlock PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Remove the password and restrictions from a PDF you\'re allowed to open, so it opens freely and can be printed, copied and edited. You need the password if the PDF asks for one.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/pdf/unlock"
      :accept="['application/pdf']"
      :hint="t('PDF · up to 50 MB')"
      :fields="fields"
      result-extension="pdf"
      result-label="PDF"
      file-name-suffix="-unlocked"
      :action-label="t('Unlock PDF')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Unlocking…')"
    >
      <template #default="{ disabled }">
        <PasswordField
          id="password" v-model="password" :label="t('Password')" autocomplete="current-password"
          :placeholder="t('Leave empty if the PDF opens without one')" :disabled="disabled"
        />
        <p class="text-muted-foreground text-xs">
          {{ t('Filekit can\'t recover a forgotten password: it only removes protection you can already open.') }}
        </p>
      </template>
    </FileConvertTool>
  </div>
</template>
