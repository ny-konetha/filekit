import { describe, expect, it } from 'vitest'
import {
  fillsPhoto,
  findCrown,
  findSpec,
  guessCrown,
  headSize,
  NO_ADJUSTMENT,
  PHOTO_SPECS,
  photoPixels,
  placePhoto,
  PX_PER_MM,
  SHEET_GAP_MM,
  SHEET_MARGIN_MM,
  sheetLayout,
  targetHeadMm,
} from '@/lib/passportPhoto'

// A head 300 px tall in the source photo, its middle at x 500
const head = { crown: 100, chin: 400, centerX: 500 }

// Where a source point lands in the passport photo (no rotation)
function land(spec: ReturnType<typeof findSpec>, y: number, adjust = NO_ADJUSTMENT) {
  const p = placePhoto(spec, head, adjust)
  return p.y + (y - p.sourceY) * p.scale
}

describe('passport photo specs', () => {
  it('aim inside every allowed head range, with the head inside the photo', () => {
    for (const spec of PHOTO_SPECS) {
      const target = targetHeadMm(spec)
      expect(target).toBeGreaterThan(spec.headMm[0])
      expect(target).toBeLessThan(spec.headMm[1])
      expect(spec.topMm + target).toBeLessThan(spec.heightMm)
    }
  })

  it('have the official sizes at 600 DPI', () => {
    expect(photoPixels(findSpec('us'))).toEqual({ width: 1205, height: 1205 }) // 2 × 2 in
    expect(photoPixels(findSpec('au'))).toEqual({ width: 827, height: 1063 }) // 35 × 45 mm
  })

  it('put US eyes 1 1/8 to 1 3/8 in from the bottom, with flat or full hair', () => {
    const us = findSpec('us')
    // The eyes are 47% of the way down a head with flat hair, up to 60% with full hair
    for (const eyesDown of [0.47, 0.6]) {
      const eyesFromBottom = us.heightMm - (us.topMm + eyesDown * targetHeadMm(us))
      expect(eyesFromBottom).toBeGreaterThanOrEqual(28.6)
      expect(eyesFromBottom).toBeLessThanOrEqual(34.9)
    }
  })
})

describe('placing the photo', () => {
  it('makes the head the target size, its top topMm below the edge, centred', () => {
    for (const spec of PHOTO_SPECS) {
      expect(headSize(spec, head).mm).toBeCloseTo(targetHeadMm(spec))
      expect(headSize(spec, head).ok).toBe(true)
      expect(land(spec, head.crown)).toBeCloseTo(spec.topMm * PX_PER_MM)
      expect(placePhoto(spec, head).x).toBeCloseTo(photoPixels(spec).width / 2)
    }
  })

  it('zooms around the top of the head, and says when the head is too big', () => {
    const us = findSpec('us')
    const zoomed = { ...NO_ADJUSTMENT, zoom: 1.3 }
    expect(land(us, head.crown, zoomed)).toBeCloseTo(us.topMm * PX_PER_MM)
    expect(headSize(us, head, zoomed)).toEqual({ mm: expect.closeTo(39), ok: false })
  })

  it('moves in millimetres', () => {
    const us = findSpec('us')
    const moved = placePhoto(us, head, { ...NO_ADJUSTMENT, moveXMm: 2, moveYMm: -1 })
    const still = placePhoto(us, head)
    expect(moved.x - still.x).toBeCloseTo(2 * PX_PER_MM)
    expect(moved.y - still.y).toBeCloseTo(-1 * PX_PER_MM)
  })
})

describe('filling the photo', () => {
  const us = findSpec('us')

  it('is filled by a photo with room around the head', () => {
    expect(fillsPhoto(us, head, NO_ADJUSTMENT, { width: 1000, height: 1000 })).toBe(true)
  })

  it('is not filled when the photo ends too close to the head', () => {
    // The head is 300 px tall and the US photo is 1.7 heads wide: 1000 px is plenty, 600 isn't
    expect(fillsPhoto(us, head, NO_ADJUSTMENT, { width: 600, height: 1000 })).toBe(false)
    expect(fillsPhoto(us, head, NO_ADJUSTMENT, { width: 1000, height: 450 })).toBe(false)
  })

  it('notices gaps from zooming out, moving and turning', () => {
    const source = { width: 1000, height: 1000 }
    expect(fillsPhoto(us, head, { ...NO_ADJUSTMENT, zoom: 0.8 }, { width: 800, height: 800 })).toBe(false)
    expect(fillsPhoto(us, head, { ...NO_ADJUSTMENT, moveXMm: 40 }, source)).toBe(false)
    expect(fillsPhoto(us, head, { ...NO_ADJUSTMENT, rotate: 10 }, { width: 700, height: 1000 })).toBe(false)
  })
})

describe('finding the top of the head', () => {
  // A band 100 px wide: transparent, then hair from row 30 (a few strands at row 25)
  function band(strandsAt: number, hairAt: number) {
    const width = 100
    const height = 60
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const hair = y >= hairAt || (y >= strandsAt && x < 2)
        pixels[(y * width + x) * 4 + 3] = hair ? 255 : 0
      }
    }
    return { pixels, width, height }
  }

  it('skips stray strands and finds where the hair really starts', () => {
    const { pixels, width, height } = band(25, 30)
    expect(findCrown(pixels, width, height)).toBe(30)
  })

  it('finds nothing in an empty band', () => {
    expect(findCrown(new Uint8ClampedArray(40 * 10 * 4), 40, 10)).toBeNull()
  })

  it('guesses from the eyes when it has to', () => {
    expect(guessCrown(200, 300)).toBeCloseTo(90)
  })
})

describe('print sheets', () => {
  it('fits 2 US photos on a 4 x 6 in print and 6 Australian ones on 10 x 15 cm', () => {
    expect(sheetLayout(findSpec('us')).copies).toHaveLength(2)
    expect(sheetLayout(findSpec('au')).copies).toHaveLength(6)
  })

  it('keeps every copy inside the margins and apart from the others', () => {
    for (const spec of PHOTO_SPECS) {
      const { widthMm, heightMm, copies } = sheetLayout(spec)
      expect([widthMm, heightMm].sort()).toEqual([spec.sheet.widthMm, spec.sheet.heightMm].sort())
      for (const [index, copy] of copies.entries()) {
        expect(copy.x).toBeGreaterThanOrEqual(SHEET_MARGIN_MM - 1e-9)
        expect(copy.y).toBeGreaterThanOrEqual(SHEET_MARGIN_MM - 1e-9)
        expect(copy.x + spec.widthMm).toBeLessThanOrEqual(widthMm - SHEET_MARGIN_MM + 1e-9)
        expect(copy.y + spec.heightMm).toBeLessThanOrEqual(heightMm - SHEET_MARGIN_MM + 1e-9)
        for (const other of copies.slice(index + 1)) {
          const apartX = Math.abs(other.x - copy.x) >= spec.widthMm + SHEET_GAP_MM - 1e-9
          const apartY = Math.abs(other.y - copy.y) >= spec.heightMm + SHEET_GAP_MM - 1e-9
          expect(apartX || apartY).toBe(true)
        }
      }
    }
  })
})
