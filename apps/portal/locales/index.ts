import type { Locale, Messages } from '@/lib/i18n'

// Loaded only for visitors who use that language
export const loadMessages: Record<Exclude<Locale, 'en'>, () => Promise<Messages>> = {
  es: async () => (await import('./es')).default,
}
