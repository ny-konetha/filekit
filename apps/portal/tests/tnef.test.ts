import { describe, expect, it } from 'vitest'
import { CompressedRtfError, decompressRtf, PRESET_LENGTH } from '@/lib/compressedRtf'
import { readTnef, safeName, TnefError } from '@/lib/tnef'

const hex = (text: string) => Uint8Array.from(text.match(/../g)!.map(pair => Number.parseInt(pair, 16)))
const u16 = (n: number) => [n & 255, n >> 8]
const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]
const pad = (bytes: number[]) => [...bytes, ...Array.from({ length: (4 - (bytes.length % 4)) % 4 }, () => 0)]
const latin1 = (text: string) => [...text].map(c => c.charCodeAt(0))
const utf16 = (text: string) => [...text].flatMap(c => u16(c.charCodeAt(0)))

/** A TNEF attribute: level, id (with its type), data, and the checksum */
function attribute(level: number, id: number, data: number[] | Uint8Array): number[] {
  const bytes = [...data]
  return [level, ...u32(id), ...u32(bytes.length), ...bytes, ...u16(bytes.reduce((a, b) => a + b, 0) & 0xFFFF)]
}

/** MAPI properties: [type, id, value] */
function properties(...props: [number, number, number | number[]][]): number[] {
  const out = [...u32(props.length)]
  for (const [type, id, value] of props) {
    out.push(...u32((id << 16) | type))
    if (typeof value === 'number')
      out.push(...u32(value))
    else
      out.push(...u32(1), ...u32(value.length), ...pad(value))
  }
  return out
}

const tnef = (...attributes: number[][]) => Uint8Array.from([...u32(0x223E9F78), ...u16(0x1234), ...attributes.flat()])

const MESSAGE = 1
const ATTACHMENT = 2
const SUBJECT = 0x00018004
const CODEPAGE = 0x00069007
const MESSAGE_PROPS = 0x00069003
const START = 0x00069002
const TITLE = 0x00018010
const DATA = 0x0006800F
const ATTACHMENT_PROPS = 0x00069005

function file(title: string, content: string, props?: number[]): number[][] {
  return [
    attribute(ATTACHMENT, START, new Array(14).fill(0)),
    attribute(ATTACHMENT, TITLE, [...latin1(title), 0]),
    attribute(ATTACHMENT, DATA, latin1(content)),
    ...(props ? [attribute(ATTACHMENT, ATTACHMENT_PROPS, props)] : []),
  ]
}

describe('compressed RTF', () => {
  it('has the preset dictionary of the specification', () => {
    expect(PRESET_LENGTH).toBe(207)
  })

  it('decompresses the worked example in [MS-OXRTFCP]', () => {
    const data = hex('2d0000002b0000004c5a4675f1c5c7a703000a0072637067313235423' + '20af32068656c090020627705b06c647d0a800fa0')
    expect(new TextDecoder().decode(decompressRtf(data))).toBe('{\\rtf1\\ansi\\ansicpg1252\\pard hello world}\r\n')
  })

  it('takes uncompressed RTF too', () => {
    const rtf = latin1('{\\rtf1 hi}')
    const data = Uint8Array.from([...u32(rtf.length + 12), ...u32(rtf.length), ...latin1('MELA'), ...u32(0), ...rtf])
    expect(new TextDecoder().decode(decompressRtf(data))).toBe('{\\rtf1 hi}')
  })

  it('refuses other data, and doesn\'t trust the size it\'s told', () => {
    expect(() => decompressRtf(new Uint8Array(20))).toThrow(CompressedRtfError)
    const huge = Uint8Array.from([...u32(12), ...u32(0xFFFFFFFF), ...latin1('LZFu'), ...u32(0), 0, 65])
    expect(decompressRtf(huge).length).toBeLessThan(100)
  })
})

describe('winmail.dat', () => {
  it('lists the attachments, with their long names and types', () => {
    const message = readTnef(tnef(
      attribute(MESSAGE, SUBJECT, [...latin1('Invoice'), 0]),
      ...file('REPORT~1.PDF', '%PDF-1.7', properties([0x001F, 0x3707, [...utf16('Report for March.pdf'), 0, 0]], [0x001E, 0x370E, [...latin1('application/pdf'), 0]])),
      ...file('notes.txt', 'hello'),
    ))
    expect(message.subject).toBe('Invoice')
    expect(message.damaged).toBe(false)
    expect(message.attachments.map(a => [a.name, new TextDecoder().decode(a.data), a.type])).toEqual([
      ['Report for March.pdf', '%PDF-1.7', 'application/pdf'],
      ['notes.txt', 'hello', undefined],
    ])
  })

  it('reads the message text, and names in the file\'s code page', () => {
    const html = latin1('<p>Hi</p>')
    const message = readTnef(tnef(
      attribute(MESSAGE, CODEPAGE, [...u32(1251), ...u32(0)]),
      attribute(MESSAGE, MESSAGE_PROPS, properties([0x001F, 0x1000, [...utf16('Plain text'), 0, 0]], [0x0102, 0x1013, html])),
      ...file('\xCE\xF2\xF7\xE5\xF2.doc', 'x'), // "Отчет" in Windows-1251
    ))
    expect(message.text).toBe('Plain text')
    expect(new TextDecoder().decode(message.html)).toBe('<p>Hi</p>')
    expect(message.attachments[0]!.name).toBe('Отчет.doc')
  })

  it('skips named and multi-valued properties', () => {
    const named = [...u32((0x8001 << 16) | 0x0003), ...new Array(16).fill(7), ...u32(1), ...u32(4), ...pad(utf16('ab')), ...u32(5)]
    const multiple = [...u32((0x1001 << 16) | 0x1003), ...u32(2), ...u32(1), ...u32(2)]
    const props = [...u32(3), ...named, ...multiple, ...properties([0x001E, 0x3707, [...latin1('long name.txt'), 0]]).slice(4)]
    const message = readTnef(tnef(...file('SHORT.TXT', 'x', props)))
    expect(message.attachments[0]!.name).toBe('long name.txt')
    expect(message.damaged).toBe(false)
  })

  it('takes the files out of an attached email', () => {
    const inner = tnef(attribute(MESSAGE, SUBJECT, [...latin1('Forwarded'), 0]), ...file('photo.jpg', 'JPEG'))
    const object = [...new Array(16).fill(1), ...inner] // after its interface id
    const props = properties([0x0003, 0x3705, 5], [0x000D, 0x3701, object])
    const message = readTnef(tnef(
      attribute(ATTACHMENT, START, new Array(14).fill(0)),
      attribute(ATTACHMENT, ATTACHMENT_PROPS, props),
    ))
    expect(message.attachments.map(a => a.name)).toEqual(['Forwarded - photo.jpg'])
  })

  it('keeps what it read from a file that ends early', () => {
    const whole = tnef(...file('one.txt', 'first'), ...file('two.txt', 'second'))
    const message = readTnef(whole.subarray(0, whole.length - 5))
    expect(message.damaged).toBe(true)
    expect(message.attachments.map(a => a.name)).toEqual(['one.txt'])
  })

  it('isn\'t fooled by sizes larger than the file', () => {
    const message = readTnef(tnef([MESSAGE, ...u32(SUBJECT), ...u32(0x7FFFFFFF), 1, 2, 3]))
    expect(message.damaged).toBe(true)
    expect(message.attachments).toEqual([])
  })

  it('refuses other files', () => {
    expect(() => readTnef(Uint8Array.from(latin1('%PDF-1.7 ...')))).toThrow(TnefError)
    expect(() => readTnef(new Uint8Array(3))).toThrow(TnefError)
  })

  it('makes names safe to save', () => {
    expect(safeName('../../etc/passwd', 0)).toBe('_.._etc_passwd')
    expect(safeName('a:b*c?.txt', 0)).toBe('a_b_c_.txt')
    expect(safeName('  ...  ', 2)).toBe('attachment-3')
    expect(safeName('ok.pdf', 0)).toBe('ok.pdf')
  })
})
