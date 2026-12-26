import { afterEach, describe, expect, it } from 'vitest'
import { setLanguage } from '@/lib/i18n'
import { menus, navigation } from '@/lib/navigation'
import { tools } from '@/lib/tools'
import { searchTools } from '@/lib/toolSearch'
import { loadMessages } from '@/locales'

const first = (query: string) => searchTools(query)[0]?.to

describe('search', () => {
  afterEach(() => setLanguage(() => ({ locale: 'en', messages: null })))

  it.each([
    ['merge', '/pdf/merge'],
    ['combine', '/pdf/merge'],
    ['shrink pdf', '/pdf/compress'],
    ['compress pdf to 100kb', '/pdf/compress-to-size'],
    ['signature', '/pdf/sign'],
    ['pdf to word', '/pdf/to-word'],
    ['word to pdf', '/pdf/from-word'],
    ['docx', '/pdf/from-word'],
    ['xlsx to pdf', '/pdf/from-excel'],
    ['pdf to excel', '/pdf/to-excel'],
    ['bank statement', '/pdf/bank-statement-to-excel'],
    ['transactions', '/pdf/bank-statement-to-excel'],
    ['slides', '/pdf/from-powerpoint'],
    ['jpg to pdf', '/image/jpg-to-pdf'],
    ['png to pdf', '/image/to-pdf'],
    ['pdf to jpg', '/pdf/to-jpg'],
    ['pdf to png', '/pdf/to-images'],
    ['heic', '/image/heic-to-jpg'],
    ['passport photo', '/image/passport-photo'],
    ['2x2 photo', '/image/us-passport-photo'],
    ['australian passport', '/image/australian-passport-photo'],
    ['png to webp', '/image/convert'],
    ['khmer pdf', '/image/to-text-pdf'],
    ['transparent background', '/image/remove-background'],
    ['background remover', '/image/remove-background'],
    ['remove password', '/pdf/unlock'],
    ['how do I rotate my file', '/pdf/rotate'],
    ['  QR!  ', '/image/qr-code'],
    ['comp', '/image/compress'],
    ['what is this file', '/open'],
    ['file with no extension', '/open'],
    ['keynote', '/open'],
    ['winmail.dat', '/office/winmail-dat-opener'],
    ['pages to pdf', '/pdf/from-document'],
    ['rtf', '/pdf/from-document'],
  ])('%s', (query, tool) => expect(first(query)).toBe(tool))

  it.each([['exel to pdf', '/pdf/from-excel'], ['mereg', '/pdf/merge'], ['watermrk', '/pdf/watermark'], ['pasword', '/pdf/protect']])(
    'forgives a typo: %s', (query, tool) => expect(first(query)).toBe(tool))

  it('finds the tools that read Khmer', () => {
    expect(searchTools('khmer').map(tool => tool.to).sort()).toEqual(['/image/extract-text', '/image/to-text-pdf'])
  })

  it('finds nothing for other things', () => {
    expect(searchTools('')).toEqual([])
    expect(searchTools(' ?! ')).toEqual([])
    expect(searchTools('pizza')).toEqual([])
    expect(searchTools('pdf pizza')).toEqual([])
  })

  it('finds every tool by its title', () => {
    expect(tools.filter(tool => first(tool.title) !== tool.to).map(tool => tool.title)).toEqual([])
  })

  it('works in Spanish, with or without accents, and in English there too', async () => {
    const messages = await loadMessages.es()
    setLanguage(() => ({ locale: 'es', messages }))
    for (const [query, tool] of [
      ['unir', '/pdf/merge'],
      ['contraseña', '/pdf/protect'],
      ['contrasena', '/pdf/protect'],
      ['tamano imagen', '/image/resize'],
      ['word a pdf', '/pdf/from-word'],
      ['pdf a word', '/pdf/to-word'],
      ['cómo firmar un documento', '/pdf/sign'],
      ['merge', '/pdf/merge'],
      ['quitar fondo', '/image/remove-background'],
    ] as const)
      expect([query, first(query)]).toEqual([query, tool])
    expect(tools.filter(tool => first(messages[tool.title]!) !== tool.to).map(tool => tool.title)).toEqual([])
  })
})

describe('menus', () => {
  it('have every tool, also in its own group', () => {
    const missing = tools.filter(tool =>
      !menus.find(menu => menu.title === tool.group)!.sections.some(section => section.items.some(item => item.to === tool.to)))
    expect(missing.map(tool => tool.to)).toEqual([])
  })

  it('list every tool once on the home page', () => {
    expect(navigation.flatMap(group => group.items.map(item => item.to)).sort()).toEqual(tools.map(tool => tool.to).sort())
  })
})
