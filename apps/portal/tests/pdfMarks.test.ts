import { describe, expect, it } from 'vitest'
import { addPageNumbers, pageLabels, pageMargin } from '@/lib/pdfPageNumbers'
import { addWatermark, planWatermark } from '@/lib/pdfWatermark'
import { makePdf, PAGES, readPages } from './pdf'

const ALL = PAGES.map((_, i) => i + 1)

describe('page numbers', () => {
  it('count from the start number, over the numbered pages only', () => {
    expect([...pageLabels({ format: 'n-of-total', pages: [2, 3, 5], start: 4 })]).toEqual([[2, '4 / 6'], [3, '5 / 6'], [5, '6 / 6']])
  })

  it('sit upright in the chosen corner of rotated and cropped pages', async () => {
    const pages = await readPages(await addPageNumbers(await makePdf(), { position: 'bottom-right', format: 'n', size: 12, pages: ALL, start: 1 }))
    pages.forEach((page, i) => {
      const [label] = page.texts
      const margin = pageMargin(page.width, page.height)
      expect(label!.text).toBe(String(i + 1))
      expect(label!.angle).toBe(0)
      expect(label!.x + label!.width).toBeCloseTo(page.width - margin, 0)
      expect(label!.y).toBeCloseTo(page.height - margin)
    })
  })

  it('leave other pages alone', async () => {
    const pages = await readPages(await addPageNumbers(await makePdf([{}, {}]), { position: 'top-left', format: 'n', size: 12, pages: [2], start: 1 }))
    expect(pages.map(p => p.texts.length)).toEqual([0, 1])
  })
})

describe('watermarks', () => {
  it('are centred and slanted the same way on every page', async () => {
    const pages = await readPages(await addWatermark(await makePdf(), {
      text: 'DRAFT', color: [1, 0, 0], opacity: 0.3, angle: 45, size: 'medium', layout: 'center', pages: ALL,
    }))
    for (const page of pages) {
      const [mark] = page.texts
      expect(mark!.angle).toBe(45)
      // From the baseline's start: half the width along it, half the capitals' height above it
      const half = mark!.width / 2
      const up = (mark!.size * 0.72) / 2
      const diagonal = Math.SQRT1_2
      expect(mark!.x + half * diagonal - up * diagonal).toBeCloseTo(page.width / 2, 0)
      expect(mark!.y - half * diagonal - up * diagonal).toBeCloseTo(page.height / 2, 0)
    }
  })

  it('cover the page when repeated, and stay within it when centred', () => {
    const tiled = planWatermark(600, 800, { aspect: 5, textWidth: 3 }, { angle: 45, size: 'small', layout: 'tile' })
    expect(tiled.placements.length).toBeGreaterThan(10)
    const tall = planWatermark(600, 800, { aspect: 0.1 }, { angle: 0, size: 'large', layout: 'center' })
    expect(tall.height).toBeCloseTo(180)
  })
})
