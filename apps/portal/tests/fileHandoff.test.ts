import { describe, expect, it } from 'vitest'
import type { Detection } from '@/lib/fileDetect'
import { asDetected, handOff, takeHandoff } from '@/lib/fileHandoff'

const file = (name: string, type = '') => new File(['data'], name, { type, lastModified: 1_700_000_000_000 })

describe('handing a file to a tool', () => {
  it('gives it to the page it was meant for, once', () => {
    const photo = file('photo.heic')
    handOff(photo, '/image/heic-to-jpg', 0)
    expect(takeHandoff('/image/heic-to-jpg', 1000)).toEqual([photo])
    expect(takeHandoff('/image/heic-to-jpg', 2000)).toBeNull()
  })

  it('keeps it from other pages, and from its own in another language', () => {
    const photo = file('photo.heic')
    handOff(photo, '/es/image/heic-to-jpg', 0)
    expect(takeHandoff('/image/heic-to-jpg', 1000)).toBeNull()
    expect(takeHandoff('/pdf/merge', 1000)).toBeNull()
    expect(takeHandoff('/es/image/heic-to-jpg', 1000)).toEqual([photo])
  })

  it('forgets it after a minute', () => {
    handOff(file('a.pdf'), '/pdf/compress', 0)
    expect(takeHandoff('/pdf/compress', 61_000)).toBeNull()
  })

  it('keeps only the latest file', () => {
    const second = file('b.pdf')
    handOff(file('a.pdf'), '/pdf/compress', 0)
    handOff(second, '/pdf/compress', 0)
    expect(takeHandoff('/pdf/compress', 1)).toEqual([second])
  })

  it('carries several files', () => {
    const photos = [file('a.heic'), file('b.heic')]
    handOff(photos, '/image/heic-to-jpg', 0)
    expect(takeHandoff('/image/heic-to-jpg', 1)).toEqual(photos)
  })
})

describe('the file as the tool sees it', () => {
  const detection = (found: Partial<Detection>): Detection => ({ kind: 'docx', extension: 'docx', extensionMatches: true, sure: true, ...found })

  it('stays as it is when its name and type are right', () => {
    const letter = file('letter.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    expect(asDetected(letter, detection({}))).toBe(letter)
  })

  it('gets the right extension and type when they were wrong', async () => {
    const result = asDetected(file('letter.pdf', 'application/pdf'), detection({ extension: 'pdf', extensionMatches: false }))
    expect(result.name).toBe('letter.docx')
    expect(result.type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    expect(await result.text()).toBe('data')
    expect(result.lastModified).toBe(1_700_000_000_000)
  })

  it('gets one when it had none, or a type when the browser gave none', () => {
    expect(asDetected(file('scan'), detection({ kind: 'pdf', extension: '', extensionMatches: false })).name).toBe('scan.pdf')
    const heic = asDetected(file('IMG_0001.HEIC'), detection({ kind: 'heic', extension: 'heic' }))
    expect([heic.name, heic.type]).toEqual(['IMG_0001.HEIC', 'image/heic'])
  })
})
