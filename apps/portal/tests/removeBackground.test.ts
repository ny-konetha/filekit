import { describe, expect, it } from 'vitest'
import { fitSize } from '@/lib/removeBackground'

describe('fitSize', () => {
  it('keeps images that already fit', () => {
    expect(fitSize(1200, 800, { side: 2048 })).toEqual({ width: 1200, height: 800 })
    expect(fitSize(4000, 3000, { pixels: 16_000_000 })).toEqual({ width: 4000, height: 3000 })
  })

  it('reduces the longest side', () => {
    expect(fitSize(3000, 6000, { side: 2048 })).toEqual({ width: 1024, height: 2048 })
  })

  it('reduces to a number of pixels, in the same shape', () => {
    const { width, height } = fitSize(8000, 6000, { pixels: 16_000_000 })
    expect(width * height).toBeLessThanOrEqual(16_000_000)
    expect(width / height).toBeCloseTo(4 / 3, 2)
  })

  it('never goes below one pixel', () => {
    expect(fitSize(10000, 1, { side: 100 })).toEqual({ width: 100, height: 1 })
  })
})
