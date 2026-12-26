import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { applePreview } from '@/lib/applePreview'
import { type FileKind, KIND_EXTENSIONS } from '@/lib/fileDetect'
import { correctedName, KIND_INFO } from '@/lib/fileKinds'
import { findOpenPage, openPageFor, openPages } from '@/lib/openPages'
import { findTool } from '@/lib/tools'

const blob = (data: Uint8Array) => new Blob([data as BlobPart])

describe('Apple previews', () => {
  const jpeg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3])

  it('takes out preview.jpg, or the 2009 thumbnail', async () => {
    const current = await applePreview(blob(zipSync({ 'Index/Document.iwa': strToU8('x'), 'preview.jpg': jpeg, 'preview-web.jpg': strToU8('small') })))
    expect(new Uint8Array(await current!.arrayBuffer())).toEqual(jpeg)
    expect(current!.type).toBe('image/jpeg')
    const old = await applePreview(blob(zipSync({ 'index.xml': strToU8('x'), 'QuickLook/Thumbnail.jpg': jpeg })))
    expect(new Uint8Array(await old!.arrayBuffer())).toEqual(jpeg)
  })

  it('gives nothing for files without one, or that aren\'t ZIP files', async () => {
    expect(await applePreview(blob(zipSync({ 'Index/Document.iwa': strToU8('x') })))).toBeNull()
    expect(await applePreview(blob(strToU8('not a zip')))).toBeNull()
  })
})

describe('file kinds', () => {
  it('explain every kind, and link only to tools that exist', () => {
    for (const [kind, info] of Object.entries(KIND_INFO)) {
      expect(info.name, kind).toBeTruthy()
      expect(info.advice.length, kind).toBeGreaterThan(0)
      for (const to of info.tools)
        expect(() => findTool(to), `${kind}: ${to}`).not.toThrow()
    }
    expect(Object.keys(KIND_INFO).sort()).toEqual(Object.keys(KIND_EXTENSIONS).sort())
  })

  it('show previews for Apple files only', () => {
    const withPreview = Object.entries(KIND_INFO).filter(([, info]) => info.preview).map(([kind]) => kind as FileKind)
    expect(withPreview.sort()).toEqual(['keynote', 'numbers', 'pages'])
  })

  it('fix the name: the wrong extension replaced, or one added', () => {
    expect(correctedName('letter.pdf', 'pdf', 'docx')).toBe('letter.docx')
    expect(correctedName('IMG_0001.JPG', 'jpg', 'heic')).toBe('IMG_0001.heic')
    expect(correctedName('download', '', 'pages')).toBe('download.pages')
    expect(correctedName('my.report.v2.zip', 'zip', 'numbers')).toBe('my.report.v2.numbers')
  })
})

describe('file type pages', () => {
  it('have unique slugs and converters that exist', () => {
    expect(new Set(openPages.map(page => page.slug)).size).toBe(openPages.length)
    for (const page of openPages) {
      expect(findOpenPage(page.slug)).toBe(page)
      if (page.convert.to !== '/open') expect(() => findTool(page.convert.to)).not.toThrow()
    }
  })

  it('are found by kind, or by a missing extension', () => {
    expect(openPageFor({ kind: 'heic', extension: 'heic' })?.slug).toBe('heic')
    expect(openPageFor({ kind: 'webp', extension: '' })?.slug).toBe('webp')
    expect(openPageFor({ kind: 'ods', extension: 'ods' })?.slug).toBe('odt')
    expect(openPageFor({ kind: 'keynote', extension: 'key' })?.slug).toBe('keynote')
    expect(openPageFor({ kind: 'pdf', extension: '' })?.slug).toBe('no-extension')
    expect(openPageFor({ kind: 'pdf', extension: 'docx' })).toBeUndefined()
  })
})
