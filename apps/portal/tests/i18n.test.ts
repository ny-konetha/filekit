import { afterEach, describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'
import { API_MESSAGES } from '@/lib/api'
import { localePath, setLanguage, splitPath, t, translateMessage } from '@/lib/i18n'
import { loadMessages } from '@/locales'
import { markedTexts, sourceFiles } from './messages'

const texts = markedTexts()
const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(m => m[0]).sort()

describe.each(Object.entries(loadMessages))('the %s translation', async (_code, load) => {
  const messages = await load()

  it('has every text', () => {
    expect([...texts.keys()].filter(text => !messages[text]?.trim())).toEqual([])
  })

  it('has nothing the source no longer uses', () => {
    expect(Object.keys(messages).filter(text => !texts.has(text))).toEqual([])
  })

  it('keeps the placeholders', () => {
    const wrong = Object.entries(messages).filter(([text, translated]) => placeholders(text).join() !== placeholders(translated).join())
    expect(wrong).toEqual([])
  })
})

// Text in a template that isn't in t('…') would stay English on every page
it('marks all text in templates', () => {
  // Names, symbols and sample values that are the same in every language
  const same = new Set(['Filekit', 'WPA / WPA2 / WPA3', 'WEP', 'PDF', 'px', 'pt', 'KB', 'PNG', 'SVG', 'JPG', 'ZIP', 'x', ').'])
  const unmarked: string[] = []
  for (const { name, code } of sourceFiles().filter(file => file.name.endsWith('.vue'))) {
    const check = (text: string) => {
      const trimmed = text.trim()
      if (/[a-z]{2}/i.test(trimmed) && !same.has(trimmed) && !/@|https?:|^\+?\d/.test(trimmed))
        unmarked.push(`${name}: ${trimmed}`)
    }
    const visit = (node: any) => {
      if (node.type === 2)
        check(node.content)
      for (const prop of node.props ?? []) {
        if (prop.type === 6 && ['aria-label', 'title', 'alt', 'placeholder', 'label', 'hint', 'description'].includes(prop.name) && prop.value)
          check(prop.value.content)
      }
      node.children?.forEach?.(visit)
    }
    const template = parse(code).descriptor.template?.ast
    if (template)
      visit(template)
  }
  expect(unmarked).toEqual([])
})

describe('languages', () => {
  afterEach(() => setLanguage(() => ({ locale: 'en', messages: null })))

  it('are part of the path', () => {
    expect(splitPath('/es/pdf/merge')).toEqual({ locale: 'es', path: '/pdf/merge' })
    expect(splitPath('/es')).toEqual({ locale: 'es', path: '/' })
    expect(splitPath('/pdf/merge/')).toEqual({ locale: 'en', path: '/pdf/merge' })
    expect(splitPath('/estimates')).toEqual({ locale: 'en', path: '/estimates' })
    expect(localePath('/', 'es')).toBe('/es')
    expect(localePath('/pdf/merge', 'es')).toBe('/es/pdf/merge')
    expect(localePath('/pdf/merge', 'en')).toBe('/pdf/merge')
  })

  it('fill in placeholders and hide notes after |', () => {
    expect(t('Page {n} of {total}', { n: 2, total: undefined })).toBe('Page 2 of ')
    expect(t('Free|shape')).toBe('Free')
  })

  it('translate what the APIs answer', async () => {
    const messages = await loadMessages.es()
    setLanguage(() => ({ locale: 'es', messages }))
    expect(translateMessage('Could not read image \'a {b} (1).png\'', API_MESSAGES)).toBe('No se pudo leer la imagen «a {b} (1).png»')
    expect(translateMessage('PDF has 12 pages; the maximum is 10', API_MESSAGES)).toBe('El PDF tiene 12 páginas; el máximo es 10')
    expect(translateMessage('Something new', API_MESSAGES)).toBe('Something new')
  })
})
