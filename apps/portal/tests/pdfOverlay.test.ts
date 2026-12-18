import { describe, expect, it } from 'vitest'
import { PdfEditError } from '@/lib/pdfEdit'
import { BASELINE, byLayer, drawOverlay, fontSize, LINE_HEIGHT, loadTextMeasurer, type OverlayItem, textBox, type TextItem } from '@/lib/pdfOverlay'
import { makePdf, PAGES, readPages } from './pdf'

const text = (over: Partial<TextItem> = {}): TextItem => ({
  id: 1,
  page: 1,
  kind: 'text',
  text: 'Hello',
  font: 'sans',
  bold: false,
  color: '#112233',
  x: 60,
  y: 90,
  width: 100,
  height: 20 * LINE_HEIGHT,
  ...over,
})

describe('drawOverlay', () => {
  it('puts text where it was placed, upright, on rotated and cropped pages', async () => {
    const items = PAGES.map((_, i) => text({ id: i, page: i + 1 }))
    const pages = await readPages(await drawOverlay(await makePdf(), items, [], 'x'))
    expect(pages).toHaveLength(PAGES.length)
    for (const page of pages) {
      expect(page.texts).toHaveLength(1)
      const [seen] = page.texts
      expect(seen!.text).toBe('Hello')
      expect(seen!.angle).toBe(0)
      expect(seen!.size).toBeCloseTo(20)
      expect(seen!.x).toBeCloseTo(60)
      expect(seen!.y).toBeCloseTo(90 + BASELINE * 20 * LINE_HEIGHT)
    }
  })

  it('writes several lines, one line height apart', async () => {
    const item = text({ text: 'One\n\nThree', height: 3 * 12 * LINE_HEIGHT })
    const [page] = await readPages(await drawOverlay(await makePdf([{}]), [item], [], 'x'))
    expect(page!.texts.map(t => t.text)).toEqual(['One', 'Three'])
    expect(page!.texts[1]!.y - page!.texts[0]!.y).toBeCloseTo(2 * 12 * LINE_HEIGHT)
  })

  it('writes Spanish letters', async () => {
    const [page] = await readPages(await drawOverlay(await makePdf([{}]), [text({ text: '¿Mañana? ¡Sí, camión!' })], [], 'x'))
    expect(page!.texts.map(t => t.text).join('')).toBe('¿Mañana? ¡Sí, camión!')
  })

  it('explains text the fonts can\'t write', async () => {
    await expect(drawOverlay(await makePdf([{}]), [text({ text: 'สวัสดี' })], [], 'x')).rejects.toBeInstanceOf(PdfEditError)
  })
})

describe('text boxes', () => {
  it('keep the font size they were made for', async () => {
    const measure = await loadTextMeasurer()
    for (const value of ['One line', 'Two\nlines']) {
      const item = text({ text: value })
      const box = textBox(measure, item, 17)!
      expect(fontSize({ text: value, height: box.height })).toBeCloseTo(17)
    }
  })

  it('are as wide as the widest line, and wider in bold', async () => {
    const measure = await loadTextMeasurer()
    const long = textBox(measure, text({ text: 'A much longer line' }), 10)!
    expect(textBox(measure, text({ text: 'Short\nA much longer line' }), 10)!.width).toBe(long.width)
    expect(textBox(measure, text({ text: 'A much longer line', bold: true }), 10)!.width).toBeGreaterThan(long.width)
  })

  it('have no size for text that can\'t be written', async () => {
    expect(textBox(await loadTextMeasurer(), text({ text: 'สวัสดี' }), 10)).toBeNull()
  })
})

it('stacks text above white-out, whatever the order', () => {
  const base = { page: 1, x: 0, y: 0, width: 1, height: 1, color: '#ffffff', strokeWidth: 1 }
  const items: OverlayItem[] = [text(), { ...base, id: 2, kind: 'rect' }, { ...base, id: 3, kind: 'whiteout' }]
  expect(byLayer(items).map(i => i.kind)).toEqual(['whiteout', 'rect', 'text'])
})
