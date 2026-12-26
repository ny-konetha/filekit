// winmail.dat (TNEF): Outlook's wrapper for an email's text and attachments, which
// other email apps show as one file nobody can open. Read in the browser, from
// Microsoft's published specification, [MS-OXTNEF]: nothing is uploaded.

import { decompressRtf } from './compressedRtf'

/** Not a winmail.dat file. */
export class TnefError extends Error {}

export interface TnefAttachment {
  name: string
  data: Uint8Array
  /** Its MIME type, if the file says */
  type?: string
}

export interface TnefMessage {
  subject: string
  /** The message text, in each form the file has */
  text?: string
  html?: Uint8Array
  rtf?: Uint8Array
  /** Including those of emails attached to it */
  attachments: TnefAttachment[]
  /** The file ends early or is damaged: what came before is here */
  damaged: boolean
}

const SIGNATURE = 0x223E9F78
const MESSAGE = 1
const ATTACHMENT = 2

// Attributes, by the lower half of their id (the upper half says their type)
const SUBJECT = 0x8004
const BODY = 0x800C
const MESSAGE_PROPERTIES = 0x9003
const ATTACHMENT_START = 0x9002 // attAttachRenddata: each attachment begins with it
const ATTACHMENT_TITLE = 0x8010
const ATTACHMENT_DATA = 0x800F
const ATTACHMENT_PROPERTIES = 0x9005
const CODEPAGE = 0x9007

// MAPI properties, by id
const PR_SUBJECT = 0x0037
const PR_BODY = 0x1000
const PR_RTF_COMPRESSED = 0x1009
const PR_BODY_HTML = 0x1013
const PR_ATTACH_DATA = 0x3701
const PR_ATTACH_FILENAME = 0x3704
const PR_ATTACH_METHOD = 0x3705
const PR_ATTACH_LONG_FILENAME = 0x3707
const PR_ATTACH_MIME_TAG = 0x370E
const EMBEDDED_MESSAGE = 5

const MAX_DEPTH = 4 // emails attached to emails attached to...
const MAX_ATTACHMENTS = 1000

type Value = number | string | Uint8Array

/** Reads a winmail.dat file. Throws TnefError if it isn't one. */
export function readTnef(bytes: Uint8Array): TnefMessage {
  return read(bytes, 0)
}

function read(bytes: Uint8Array, depth: number): TnefMessage {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 6 || view.getUint32(0, true) !== SIGNATURE)
    throw new TnefError('Not a winmail.dat file')

  const message: TnefMessage = { subject: '', attachments: [], damaged: false }
  let decode = decoder(1252)
  const found: { title?: string, data?: Uint8Array, properties?: Map<number, Value> }[] = []
  let properties = new Map<number, Value>()
  let body: string | undefined

  let at = 6
  // Some files have a few spare bytes at the end, too few for another attribute
  while (at + 9 <= bytes.length) {
    const level = bytes[at]!
    const id = view.getUint32(at + 1, true) & 0xFFFF
    const length = view.getUint32(at + 5, true)
    const start = at + 9
    if (length > bytes.length - start - 2) {
      message.damaged = true
      break
    }
    const data = bytes.subarray(start, start + length)
    at = start + length + 2 // and a checksum, not checked: the data is read with care anyway

    if (level === MESSAGE) {
      if (id === CODEPAGE && length >= 4)
        decode = decoder(new DataView(data.buffer, data.byteOffset, length).getUint32(0, true))
      else if (id === SUBJECT)
        message.subject = text(decode, data)
      else if (id === BODY)
        body = text(decode, data)
      else if (id === MESSAGE_PROPERTIES)
        properties = readProperties(data, decode, message)
    }
    else if (level === ATTACHMENT) {
      if (id === ATTACHMENT_START) {
        if (found.length >= MAX_ATTACHMENTS)
          break
        found.push({})
      }
      const current = found.at(-1)
      if (!current)
        continue
      if (id === ATTACHMENT_TITLE)
        current.title = text(decode, data)
      else if (id === ATTACHMENT_DATA)
        current.data = data
      else if (id === ATTACHMENT_PROPERTIES)
        current.properties = readProperties(data, decode, message)
    }
  }

  message.subject ||= asString(properties.get(PR_SUBJECT)) ?? ''
  message.text = asString(properties.get(PR_BODY)) ?? body
  const html = properties.get(PR_BODY_HTML)
  message.html = typeof html === 'string' ? new TextEncoder().encode(html) : html instanceof Uint8Array ? html : undefined
  const rtf = properties.get(PR_RTF_COMPRESSED)
  if (rtf instanceof Uint8Array) {
    try {
      message.rtf = decompressRtf(rtf)
    }
    catch {
      message.damaged = true
    }
  }

  found.forEach((attachment, index) => {
    const props = attachment.properties ?? new Map<number, Value>()
    const name = asString(props.get(PR_ATTACH_LONG_FILENAME)) || asString(props.get(PR_ATTACH_FILENAME)) || attachment.title || ''
    const object = props.get(PR_ATTACH_DATA)
    if (props.get(PR_ATTACH_METHOD) === EMBEDDED_MESSAGE && object instanceof Uint8Array && depth < MAX_DEPTH)
      message.attachments.push(...attachedEmail(object.subarray(16), depth, message)) // after its interface id
    else if (attachment.data)
      message.attachments.push({ name: safeName(name, index), data: attachment.data, type: asString(props.get(PR_ATTACH_MIME_TAG)) || undefined })
  })
  return message
}

/** The files in an email attached to this one: its attachments, and its text. */
function attachedEmail(bytes: Uint8Array, depth: number, outer: TnefMessage): TnefAttachment[] {
  let inner: TnefMessage
  try {
    inner = read(bytes, depth + 1)
  }
  catch {
    outer.damaged = true
    return []
  }
  outer.damaged ||= inner.damaged
  const prefix = `${safeName(inner.subject || 'Attached email', 0)} - `
  const files = inner.attachments.map(file => ({ ...file, name: prefix + file.name }))
  if (inner.rtf)
    files.push({ name: `${prefix}message.rtf`, data: inner.rtf, type: 'application/rtf' })
  else if (inner.html)
    files.push({ name: `${prefix}message.html`, data: inner.html, type: 'text/html' })
  else if (inner.text)
    files.push({ name: `${prefix}message.txt`, data: new TextEncoder().encode(inner.text), type: 'text/plain' })
  return files
}

/** MAPI properties (MS-OXTNEF 2.1.3.4), by id. Named ones are skipped. */
function readProperties(data: Uint8Array, decode: TextDecoder, message: TnefMessage): Map<number, Value> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const result = new Map<number, Value>()
  let at = 0
  const need = (count: number) => {
    if (count < 0 || at + count > data.length)
      throw new RangeError('Ends early')
  }
  const u32 = () => {
    need(4)
    at += 4
    return view.getUint32(at - 4, true)
  }
  const padded = (length: number) => {
    need(length)
    const bytes = data.subarray(at, at + length)
    at += length + ((4 - (length % 4)) % 4)
    return bytes
  }

  try {
    const count = u32()
    for (let n = 0; n < count && at < data.length; n++) {
      const tag = u32()
      const type = tag & 0xFFFF
      const id = tag >>> 16
      if (id >= 0x8000) { // a named property: its GUID, then a number or a name
        need(16)
        at += 16
        if (u32() === 0)
          u32()
        else
          padded(u32())
      }
      const multiple = (type & 0x1000) !== 0
      const base = type & 0x0FFF
      const values = multiple || VARIABLE.has(base) ? u32() : 1
      if (values > data.length)
        throw new RangeError('Too many values')
      let value: Value | undefined
      for (let v = 0; v < values; v++) {
        if (VARIABLE.has(base)) {
          const bytes = padded(u32())
          value ??= base === 0x001F ? utf16(bytes) : base === 0x001E ? text(decode, bytes) : bytes
        }
        else {
          const size = FIXED[base]
          if (size === undefined)
            throw new RangeError('Unknown type')
          need(size)
          value ??= size === 4 ? view.getInt32(at, true) : undefined
          at += size
        }
      }
      if (!multiple && value !== undefined && id < 0x8000)
        result.set(id, value)
    }
  }
  catch {
    message.damaged = true
  }
  return result
}

// Sizes in TNEF: 2-byte values take 4
const FIXED: Record<number, number> = {
  0x0001: 4, 0x0002: 4, 0x0003: 4, 0x0004: 4, 0x000A: 4, 0x000B: 4,
  0x0005: 8, 0x0006: 8, 0x0007: 8, 0x0014: 8, 0x0040: 8,
  0x0048: 16,
}
// Strings, binary and objects: a count, then each one's length and bytes
const VARIABLE = new Set([0x001E, 0x001F, 0x0102, 0x000D])

function asString(value: Value | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function text(decode: TextDecoder, bytes: Uint8Array): string {
  return decode.decode(bytes).replace(/\0+$/, '')
}

function utf16(bytes: Uint8Array): string {
  return new TextDecoder('utf-16le').decode(bytes).replace(/\0+$/, '')
}

/** A decoder for a Windows code page, or Western European if the browser lacks it. */
function decoder(codepage: number): TextDecoder {
  const labels: Record<number, string> = { 65001: 'utf-8', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 874: 'windows-874' }
  const label = labels[codepage]
    ?? (codepage >= 1250 && codepage <= 1258 ? `windows-${codepage}` : codepage >= 28591 && codepage <= 28605 ? `iso-8859-${codepage - 28590}` : 'windows-1252')
  try {
    return new TextDecoder(label)
  }
  catch {
    return new TextDecoder('windows-1252')
  }
}

/** A file name that is safe to save: no folders, no characters Windows refuses. */
export function safeName(name: string, index: number): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\u0000-\u001F\u007F/\\:*?"<>|]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 180)
  return clean || `attachment-${index + 1}`
}
