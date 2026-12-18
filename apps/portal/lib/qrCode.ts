// QR codes, made in the browser: what goes in them (links, Wi-Fi, contacts…),
// and drawing them as SVG or PNG. Encoding is done by uqr (MIT).

import { encode } from 'uqr'
import { t } from '@/lib/i18n'

export type QrKind = 'link' | 'text' | 'wifi' | 'email' | 'phone' | 'contact'
export type Ecc = 'L' | 'M' | 'Q' | 'H'

export interface QrContent {
  link: { url: string }
  text: { text: string }
  wifi: { ssid: string, password: string, security: 'WPA' | 'WEP' | 'nopass', hidden: boolean }
  email: { to: string, subject: string, body: string }
  phone: { number: string }
  contact: { firstName: string, lastName: string, phone: string, email: string, organization: string, url: string }
}

export class QrError extends Error {}

// ---------- What goes in the code ----------

/** Wi-Fi fields escape \ ; , : and " with a backslash. */
function wifiEscape(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1')
}

/** vCard text escapes \ , ; and newlines. */
function vcardEscape(value: string): string {
  return value.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n')
}

/** A web address, with https:// added when someone types just "example.com". */
export function normalizeUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed || /^[a-z][\w+.-]*:/i.test(trimmed))
    return trimmed
  return `https://${trimmed}`
}

/** The text stored in the QR code, or '' while the required fields are empty. */
export function qrText<K extends QrKind>(kind: K, content: QrContent[K]): string {
  switch (kind) {
    case 'link':
      return normalizeUrl((content as QrContent['link']).url)
    case 'text':
      return (content as QrContent['text']).text
    case 'wifi': {
      const { ssid, password, security, hidden } = content as QrContent['wifi']
      if (!ssid)
        return ''
      const parts = [`T:${security}`, `S:${wifiEscape(ssid)}`]
      if (security !== 'nopass')
        parts.push(`P:${wifiEscape(password)}`)
      if (hidden)
        parts.push('H:true')
      return `WIFI:${parts.join(';')};;`
    }
    case 'email': {
      const { to, subject, body } = content as QrContent['email']
      if (!to.trim())
        return ''
      const query = [subject && `subject=${encodeURIComponent(subject)}`, body && `body=${encodeURIComponent(body)}`].filter(Boolean)
      return `mailto:${to.trim()}${query.length ? `?${query.join('&')}` : ''}`
    }
    case 'phone': {
      const number = (content as QrContent['phone']).number.replace(/[^\d+*#]/g, '')
      return number ? `tel:${number}` : ''
    }
    case 'contact': {
      const c = content as QrContent['contact']
      const name = [c.firstName, c.lastName].map(s => s.trim()).filter(Boolean).join(' ')
      if (!name && !c.phone.trim() && !c.email.trim())
        return ''
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${vcardEscape(c.lastName.trim())};${vcardEscape(c.firstName.trim())};;;`,
        `FN:${vcardEscape(name || c.organization.trim() || c.phone.trim() || c.email.trim())}`,
        c.organization.trim() && `ORG:${vcardEscape(c.organization.trim())}`,
        c.phone.trim() && `TEL;TYPE=CELL:${c.phone.trim()}`,
        c.email.trim() && `EMAIL:${c.email.trim()}`,
        c.url.trim() && `URL:${normalizeUrl(c.url)}`,
        'END:VCARD',
      ]
      return lines.filter(Boolean).join('\r\n')
    }
  }
  return ''
}

// ---------- The code itself ----------

export interface QrMatrix {
  /** Modules (squares) across, quiet zone included */
  size: number
  /** true = dark */
  modules: boolean[][]
}

export function makeQr(text: string, ecc: Ecc, margin: number): QrMatrix {
  try {
    const qr = encode(text, { ecc, border: margin })
    return { size: qr.size, modules: qr.data }
  }
  catch {
    throw new QrError(t('That\'s too much for one QR code. Shorten the text, or choose a lower error correction.'))
  }
}

/** The dark squares as one SVG path, a rectangle per run of squares in each row. */
function darkPath(qr: QrMatrix): string {
  const parts: string[] = []
  qr.modules.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      if (!row[x]) {
        x++
        continue
      }
      const start = x
      while (x < row.length && row[x])
        x++
      parts.push(`M${start} ${y}h${x - start}v1h${start - x}z`)
    }
  })
  return parts.join('')
}

export function qrSvg(qr: QrMatrix, dark: string, light: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qr.size} ${qr.size}" shape-rendering="crispEdges">`
    + `<rect width="${qr.size}" height="${qr.size}" fill="${light}"/>`
    + `<path d="${darkPath(qr)}" fill="${dark}"/></svg>`
}

/** A PNG about `pixels` wide; each square gets a whole number of pixels, so edges stay sharp. */
export async function qrPng(qr: QrMatrix, dark: string, light: string, pixels: number): Promise<Blob> {
  const scale = Math.max(1, Math.round(pixels / qr.size))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = qr.size * scale
  const context = canvas.getContext('2d')!
  context.fillStyle = light
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = dark
  qr.modules.forEach((row, y) => row.forEach((on, x) => {
    if (on)
      context.fillRect(x * scale, y * scale, scale, scale)
  }))
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new QrError(t('Could not create the image.'))), 'image/png'))
}

// ---------- Will it scan? ----------

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** A warning when phones may struggle to read these colours, or null. */
export function colorWarning(dark: string, light: string): string | null {
  const d = luminance(dark)
  const l = luminance(light)
  if (d > l)
    return t('The code is lighter than its background. Many phones can\'t read that: make the code the darker colour.')
  if ((l + 0.05) / (d + 0.05) < 4)
    return t('These colours are close together, so some phones may not read the code. Choose more contrast.')
  return null
}
