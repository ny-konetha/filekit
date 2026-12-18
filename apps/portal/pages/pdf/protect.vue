<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { t } from '@/lib/i18n'

useToolSeo('/pdf/protect')

const config = useRuntimeConfig()

const password = ref('')
const confirm = ref('')
const allowPrint = ref(true)
const allowCopy = ref(true)
const allowEdit = ref(true)

const mismatch = computed(() => !!confirm.value && confirm.value !== password.value)
const canConvert = computed(() => !!password.value && password.value === confirm.value)
const fields = computed(() => ({
  password: password.value,
  allow_print: String(allowPrint.value),
  allow_copy: String(allowCopy.value),
  allow_edit: String(allowEdit.value),
}))

const PERMISSIONS = [
  { model: allowPrint, label: t('Allow printing') },
  { model: allowCopy, label: t('Allow copying text and images') },
  { model: allowEdit, label: t('Allow editing, comments and form filling') },
]
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <header class="space-y-2">
      <p class="text-muted-foreground text-sm">PDF</p>
      <h1 class="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Lock class="size-7" />
        {{ t('Protect PDF') }}
      </h1>
      <p class="text-muted-foreground">
        {{ t('Add a password to a PDF with strong AES-256 encryption, so only people who know it can open the file. You can also stop printing, copying or editing.') }}
      </p>
    </header>

    <FileConvertTool
      :base-url="config.public.apiConvertUrl"
      endpoint="/pdf/protect"
      :accept="['application/pdf']"
      :hint="t('PDF · up to 50 MB')"
      :fields="fields"
      :can-convert="canConvert"
      result-extension="pdf"
      result-label="PDF"
      file-name-suffix="-protected"
      :action-label="t('Protect PDF')"
      :new-file-label="t('New PDF')"
      :busy-label="t('Encrypting…')"
    >
      <template #default="{ disabled }">
        <PasswordField id="password" v-model="password" :label="t('Password')" :disabled="disabled" />
        <PasswordField
          id="confirm" v-model="confirm" :label="t('Repeat the password')" :disabled="disabled" :invalid="mismatch"
        />
        <p v-if="mismatch" class="text-destructive text-xs">{{ t('The passwords don\'t match.') }}</p>
        <p class="text-muted-foreground text-xs">
          {{ t('Keep the password safe: if it\'s lost, the PDF can\'t be opened, by us or anyone else.') }}
        </p>
        <fieldset class="space-y-2 pt-1">
          <legend class="text-sm font-semibold">{{ t('Permissions') }}</legend>
          <label v-for="permission in PERMISSIONS" :key="permission.label" class="flex items-center gap-2 text-sm">
            <input v-model="permission.model.value" type="checkbox" :disabled="disabled" class="accent-primary size-4">
            {{ permission.label }}
          </label>
          <p class="text-muted-foreground text-xs">
            {{ t('Most PDF apps respect these limits once the file is opened, but they can\'t stop someone from taking a screenshot.') }}
          </p>
        </fieldset>
      </template>
    </FileConvertTool>
  </div>
</template>
