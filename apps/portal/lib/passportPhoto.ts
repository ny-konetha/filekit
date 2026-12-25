// Passport photos: the official sizes, and where the photo goes so that the head is
// the right size. Everything here is plain geometry, so it can be tested; the page
// (PassportPhotoTool.vue) draws with it.
//
// Head size is measured from the bottom of the chin to the top of the head (hair
// included). The tool aims for the middle of each allowed range.

import { msg } from '@/lib/i18n'

export type PhotoSpecId = 'us' | 'ca' | 'au' | 'uk'

export interface PhotoSpec {
  id: PhotoSpecId
  name: string // msg(): translate with t()
  widthMm: number
  heightMm: number
  headMm: [number, number] // allowed chin-to-crown range
  topMm: number // space above the head, chosen so the eyes land where the rules want them
  background: string
  source: string // the official rules
}

// Checked on the governments' own pages (December 2026). Keep the sources current.
export const PHOTO_SPECS: PhotoSpec[] = [
  {
    // 2 × 2 in; head 1 to 1 3/8 in; eyes 1 1/8 to 1 3/8 in from the bottom. With the head's
    // top 4 mm down, the eyes stay in that range for flat hair (eyes 47% down the head) and
    // for full hair (up to 60%: a real portrait measured 59%).
    id: 'us',
    name: msg('US passport'),
    widthMm: 51,
    heightMm: 51,
    headMm: [25, 35],
    topMm: 4,
    background: '#ffffff',
    source: 'https://travel.state.gov/en/passports/apply/help/photos.html',
  },
  {
    id: 'ca',
    name: msg('Canadian passport'),
    widthMm: 50,
    heightMm: 70,
    headMm: [31, 36],
    topMm: 7,
    background: '#ffffff',
    source: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html',
  },
  {
    // 35–40 × 45–50 mm: the smallest, as photo booths and labs print it
    id: 'au',
    name: msg('Australian passport'),
    widthMm: 35,
    heightMm: 45,
    headMm: [32, 36],
    topMm: 4,
    background: '#ffffff',
    source: 'https://www.passports.gov.au/help/passport-photos',
  },
  {
    // Light grey or cream: 5–10% grey is what photographers are told to use
    id: 'uk',
    name: msg('UK passport'),
    widthMm: 35,
    heightMm: 45,
    headMm: [29, 34],
    topMm: 5,
    background: '#ebebeb',
    source: 'https://www.gov.uk/photos-for-passports/photo-requirements',
  },
]

export function findSpec(id: PhotoSpecId): PhotoSpec {
  return PHOTO_SPECS.find(spec => spec.id === id)!
}

export const DPI = 600 // what photo labs print at; also plenty for online applications
export const PX_PER_MM = DPI / 25.4

export function targetHeadMm(spec: PhotoSpec): number {
  return (spec.headMm[0] + spec.headMm[1]) / 2
}

/** The photo's size in pixels at DPI. */
export function photoPixels(spec: PhotoSpec): { width: number, height: number } {
  return { width: Math.round(spec.widthMm * PX_PER_MM), height: Math.round(spec.heightMm * PX_PER_MM) }
}

/**
 * The top of the head in a cut-out: the first row, from the top, where enough of the
 * face's width is opaque. `pixels` is RGBA (getImageData) of a band as wide as the
 * face, from the top of the image down to the eyes. Null when there is no such row.
 */
export function findCrown(pixels: Uint8ClampedArray, width: number, height: number, minShare = 0.05): number | null {
  const needed = Math.max(1, Math.round(width * minShare))
  for (let y = 0; y < height; y++) {
    let opaque = 0
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3]! >= 128 && ++opaque >= needed)
        return y
    }
  }
  return null
}

/** Where the head is in the source photo, in its pixels. */
export interface HeadPosition {
  crown: number // y of the top of the head
  chin: number // y of the bottom of the chin
  centerX: number // x halfway between the eyes
}

/** What people change by hand. zoom 1, no move and no turn is the automatic fit. */
export interface Adjustment {
  zoom: number
  moveXMm: number // + to the right
  moveYMm: number // + down
  rotate: number // degrees, + clockwise
}

export const NO_ADJUSTMENT: Adjustment = { zoom: 1, moveXMm: 0, moveYMm: 0, rotate: 0 }

/**
 * How to draw the source photo into the passport photo: translate to (x, y), rotate,
 * scale, then draw the source with its point (sourceX, sourceY) at the origin.
 */
export interface Placement {
  x: number
  y: number
  rotate: number // radians
  scale: number
  sourceX: number
  sourceY: number
}

/**
 * The head's middle goes to the middle of the photo across, and its top `topMm` below
 * the top edge, scaled so that the head is the target size. Then the adjustment.
 */
export function placePhoto(spec: PhotoSpec, head: HeadPosition, adjust: Adjustment = NO_ADJUSTMENT): Placement {
  const headPx = Math.max(1, head.chin - head.crown)
  const scale = (targetHeadMm(spec) * PX_PER_MM / headPx) * adjust.zoom
  const middleY = (head.crown + head.chin) / 2
  // The head's middle, where the automatic fit puts it; zooming keeps the top of the head in place
  const headHeight = targetHeadMm(spec) * PX_PER_MM * adjust.zoom
  return {
    x: photoPixels(spec).width / 2 + adjust.moveXMm * PX_PER_MM,
    y: (spec.topMm + adjust.moveYMm) * PX_PER_MM + headHeight / 2,
    rotate: adjust.rotate * Math.PI / 180,
    scale,
    sourceX: head.centerX,
    sourceY: middleY,
  }
}

/** The head's size in the passport photo, in mm, and whether the rules allow it. */
export function headSize(spec: PhotoSpec, head: HeadPosition, adjust: Adjustment = NO_ADJUSTMENT) {
  const mm = (head.chin - head.crown) * placePhoto(spec, head, adjust).scale / PX_PER_MM
  return { mm, ok: mm >= spec.headMm[0] && mm <= spec.headMm[1] }
}

/** How much the source is enlarged: above this, the photo looks soft. */
export const MAX_ENLARGEMENT = 1.6

/** A head that, when no top of head is found, is guessed from the eyes and chin. */
export function guessCrown(eyesY: number, chin: number): number {
  // The eyes are about halfway down the head, a little lower with hair
  return eyesY - (chin - eyesY) * 1.1
}
