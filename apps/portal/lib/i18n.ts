// Languages. Text is written in English where it's used, as t('Crop image');
// each other language is a dictionary from that English text (locales/). English
// pages have no prefix, the others do: /es/pdf/merge.
//
// - Placeholders: t('Page {n}', { n: 2 })
// - The same English word needing two translations: t('Free|shape'); what's
//   after the | is never shown.
// - Text defined outside a component or function, before the language is known:
//   mark it with msg('…') there, and show it with t(…).
//
// tests/i18n.test.ts fails for any text that isn't marked or translated.

export const LOCALES = [
  { code: 'en', name: 'English', tag: 'en', og: 'en_US' },
  { code: 'es', name: 'Español', tag: 'es', og: 'es_ES' },
] as const

export type Locale = typeof LOCALES[number]['code']
export type Messages = Record<string, string>

export interface Language {
  locale: Locale
  /** null in English */
  messages: Messages | null
}

const ENGLISH: Language = { locale: 'en', messages: null }

// Set by plugins/i18n.ts. In the browser the language is fixed until the page
// reloads; the server builds pages in several languages at once, so it looks
// up the one being built.
let current: () => Language = () => ENGLISH

export function setLanguage(get: () => Language) {
  current = get
}

export function locale(): Locale {
  return current().locale
}

/** The language of a path, and the path without its prefix. */
export function splitPath(path: string): { locale: Locale, path: string } {
  const match = /^\/([a-z]{2})(?=\/|$)/.exec(path)
  const found = LOCALES.find(l => l.code !== 'en' && l.code === match?.[1])
  const rest = (found ? path.slice(3) : path).replace(/\/$/, '') || '/'
  return { locale: found?.code ?? 'en', path: rest }
}

/** A page's path in a language (default: the current one): /pdf/merge → /es/pdf/merge */
export function localePath(path: string, to: Locale = locale()): string {
  if (to === 'en')
    return path
  return path === '/' ? `/${to}` : `/${to}${path}`
}

/** Marks text to translate that is defined before the language is known. */
export function msg(text: string): string {
  return text
}

export function t(text: string, values?: Record<string, string | number | undefined>): string {
  const translated = current().messages?.[text] ?? text.replace(/\|[^|]*$/, '')
  return values ? translated.replace(/\{(\w+)\}/g, (all, name) => String(name in values ? values[name] ?? '' : all)) : translated
}

/** Translates a message from the APIs, which answer in English with names and numbers filled in. */
export function translateMessage(message: string, templates: string[]): string {
  for (const template of templates) {
    const names = [...template.matchAll(/\{(\w+)\}/g)].map(m => m[1]!)
    const pattern = template.split(/\{\w+\}/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+)')
    const match = new RegExp(`^${pattern}$`, 's').exec(message)
    if (match)
      return t(template, Object.fromEntries(names.map((name, i) => [name, match[i + 1]!])))
  }
  // "statement.pdf: <message>": one of several files went wrong
  const file = /^([^:\n]+\.\w{2,5}): (.+)$/s.exec(message)
  if (file)
    return `${file[1]}: ${translateMessage(file[2]!, templates)}`
  return message
}
