import { describe, expect, it } from 'vitest'
import { fitRect, orientedSize, roundRect } from '@/lib/imageCrop'
import { parsePageRanges } from '@/lib/pageRanges'
import { colorWarning, makeQr, normalizeUrl, qrSvg, qrText } from '@/lib/qrCode'

describe('page ranges', () => {
  it('reads ranges, open ends and en dashes, in the order given', () => {
    expect(parsePageRanges('5, 1–3; 8-', 10).pages).toEqual([5, 1, 2, 3, 8, 9, 10])
    expect(parsePageRanges(' ', 3).pages).toEqual([1, 2, 3])
  })

  it.each(['x', '0', '3-1', '4', ',', '-2'])('rejects "%s" for a 3-page PDF', (text) => {
    expect(parsePageRanges(text, 3).error).toBeTruthy()
  })
})

describe('cropping', () => {
  it('swaps the sides when turned', () => {
    expect(orientedSize(30, 20, 270)).toEqual({ width: 20, height: 30 })
    expect(orientedSize(30, 20, 180)).toEqual({ width: 30, height: 20 })
  })

  it('fits the largest centred shape', () => {
    expect(fitRect(300, 200, 1)).toEqual({ x: 50, y: 0, width: 200, height: 200 })
    expect(fitRect(300, 200, 3)).toEqual({ x: 0, y: 50, width: 300, height: 100 })
    expect(fitRect(300, 200, null)).toEqual({ x: 0, y: 0, width: 300, height: 200 })
  })

  it('stays inside the image, at least one pixel big', () => {
    expect(roundRect({ x: -5, y: 190.6, width: 400, height: 50 }, 300, 200)).toEqual({ x: 0, y: 191, width: 300, height: 9 })
    expect(roundRect({ x: 300, y: 0, width: 0.2, height: 5 }, 300, 200)).toEqual({ x: 299, y: 0, width: 1, height: 5 })
  })
})

describe('QR codes', () => {
  it('adds https:// only where it\'s missing', () => {
    expect(normalizeUrl(' example.com ')).toBe('https://example.com')
    expect(normalizeUrl('mailto:a@example.com')).toBe('mailto:a@example.com')
  })

  it('escapes Wi-Fi names and passwords', () => {
    expect(qrText('wifi', { ssid: 'Cafe;"1"', password: 'a,b\\c:d', security: 'WPA', hidden: true }))
      .toBe('WIFI:T:WPA;S:Cafe\\;\\"1\\";P:a\\,b\\\\c\\:d;H:true;;')
    expect(qrText('wifi', { ssid: 'Open', password: 'unused', security: 'nopass', hidden: false })).toBe('WIFI:T:nopass;S:Open;;')
  })

  it('escapes contacts, and is empty until something is filled in', () => {
    const empty = { firstName: '', lastName: '', phone: '', email: '', organization: '', url: '' }
    expect(qrText('contact', empty)).toBe('')
    expect(qrText('contact', { ...empty, firstName: 'Ana', lastName: 'Ruiz', organization: 'A, B' }))
      .toBe('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Ruiz;Ana;;;\r\nFN:Ana Ruiz\r\nORG:A\\, B\r\nEND:VCARD')
  })

  it('draws exactly the dark squares', () => {
    const qr = makeQr('https://example.com', 'M', 2)
    const area = [...qrSvg(qr, '#000000', '#ffffff').matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0)
    expect(area).toBe(qr.modules.flat().filter(Boolean).length)
    expect(qr.modules[0]!.some(Boolean)).toBe(false) // the quiet zone
  })

  it('refuses too much text, and warns about colours phones can\'t read', () => {
    expect(() => makeQr('x'.repeat(5000), 'L', 2)).toThrow()
    expect(colorWarning('#000000', '#ffffff')).toBeNull()
    expect(colorWarning('#ffffff', '#000000')).toBeTruthy()
    expect(colorWarning('#999999', '#ffffff')).toBeTruthy()
  })
})
