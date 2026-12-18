<script setup lang="ts">
import { Check, Copy } from '@lucide/vue'
import { useClipboard } from '@vueuse/core'
import { Button } from '@/components/ui/button'
import { t } from '@/lib/i18n'

const props = defineProps<{ text: string }>()

const { copy, copied, isSupported } = useClipboard({ legacy: true, copiedDuring: 2000 })
</script>

<template>
  <Button
    variant="outline"
    size="sm"
    :disabled="!isSupported || !props.text"
    :aria-label="copied ? t('Copied') : t('Copy to clipboard')"
    @click="copy(props.text)"
  >
    <Check v-if="copied" class="text-green-600" />
    <Copy v-else />
    {{ copied ? t('Copied') : t('Copy') }}
  </Button>
</template>
