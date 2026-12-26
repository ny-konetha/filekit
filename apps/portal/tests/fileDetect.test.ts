import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { blobSource, bytesSource, detect, extensionOf, type FileKind } from '@/lib/fileDetect'

// Small stand-ins for each kind of file: their first bytes, or the parts in them, as the
// formats describe them. The names of Apple's parts are copied from real iCloud files.

function bytes(...parts: (number[] | string | Uint8Array)[]): Uint8Array {
  const list = parts.map(part => typeof part === 'string' ? strToU8(part) : Uint8Array.from(part))
  const out = new Uint8Array(list.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of list) {
    out.set(part, at)
    at += part.length
  }
  return out
}

const padded = (head: Uint8Array, size = 2048) => bytes(head, new Uint8Array(Math.max(0, size - head.length)))

function zip(names: string[], mimetype?: string): Uint8Array {
  const files: Record<string, [Uint8Array, { level: 0 }] | Uint8Array> = {}
  if (mimetype)
    files.mimetype = [strToU8(mimetype), { level: 0 }] // first, and not compressed
  for (const name of names)
    files[name] = strToU8('x')
  return zipSync(files)
}

/** A compound file ([MS-CFB], version 3) with these entries in its directory. */
function compound(names: string[]): Uint8Array {
  const entries = ['Root Entry', ...names]
  const directorySectors = Math.ceil(entries.length / 4)
  const out = new Uint8Array(512 * (2 + directorySectors))
  const view = new DataView(out.buffer)
  out.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1])
  view.setUint16(24, 0x3E, true)
  view.setUint16(26, 3, true)
  view.setUint16(28, 0xFFFE, true)
  view.setUint16(30, 9, true) // 512-byte sectors
  view.setUint16(32, 6, true)
  view.setUint32(44, 1, true) // one sector of the allocation table: sector 0
  view.setUint32(48, 1, true) // the directory starts at sector 1
  view.setUint32(56, 4096, true)
  view.setUint32(60, 0xFFFFFFFE, true)
  view.setUint32(68, 0xFFFFFFFE, true)
  for (let i = 0; i < 109; i++)
    view.setUint32(76 + i * 4, i === 0 ? 0 : 0xFFFFFFFF, true)
  // The allocation table: itself, then the directory's chain
  const fat = 512
  for (let i = 0; i < 128; i++)
    view.setUint32(fat + i * 4, 0xFFFFFFFF, true)
  view.setUint32(fat, 0xFFFFFFFD, true)
  for (let s = 1; s <= directorySectors; s++)
    view.setUint32(fat + s * 4, s === directorySectors ? 0xFFFFFFFE : s + 1, true)
  entries.forEach((name, i) => {
    const at = 1024 + i * 128
    for (let c = 0; c < name.length; c++)
      view.setUint16(at + c * 2, name.charCodeAt(c), true)
    view.setUint16(at + 64, (name.length + 1) * 2, true)
    out[at + 66] = i === 0 ? 5 : 2 // root, stream
  })
  return out
}

function ftyp(major: string, ...compatible: string[]): Uint8Array {
  const size = 16 + compatible.length * 4
  return padded(bytes([0, 0, 0, size], 'ftyp', major, [0, 0, 0, 0], ...compatible))
}

const kind = async (data: Uint8Array, name = 'file') => (await detect(bytesSource(data), name)).kind

describe('file detection', () => {
  it.each<[string, Uint8Array, FileKind]>([
    ['JPEG', padded(bytes([0xFF, 0xD8, 0xFF, 0xE0])), 'jpeg'],
    ['PNG', padded(bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])), 'png'],
    ['GIF', padded(bytes('GIF89a')), 'gif'],
    ['WebP', padded(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 ')), 'webp'],
    ['TIFF', padded(bytes('II*\0')), 'tiff'],
    ['BMP', padded(bytes('BM', [0x00, 0x08, 0, 0])), 'bmp'],
    ['HEIC', ftyp('heic', 'mif1', 'heic'), 'heic'],
    ['HEIF without heic', ftyp('mif1', 'mif1', 'miaf'), 'heic'],
    ['AVIF', ftyp('avif', 'avif', 'mif1', 'miaf'), 'avif'],
    ['AVIF that says mif1 first', ftyp('mif1', 'avif', 'miaf'), 'avif'],
    ['MP4', ftyp('isom', 'isom', 'mp41'), 'mp4'],
    ['MOV', ftyp('qt  ', 'qt  '), 'mov'],
    ['PDF', padded(bytes('%PDF-1.7\n')), 'pdf'],
    ['PDF after rubbish', padded(bytes('\r\n\r\n%PDF-1.4\n')), 'pdf'],
    ['RTF', bytes('{\\rtf1\\ansi Hello}'), 'rtf'],
    ['winmail.dat', padded(bytes([0x78, 0x9F, 0x3E, 0x22, 0x01, 0x00])), 'tnef'],
    ['RAR', padded(bytes('Rar!\x1A\x07\x01\x00')), 'rar'],
    ['7-Zip', padded(bytes([0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C])), '7z'],
    ['program', padded(bytes('MZ', [0x90, 0])), 'exe'],
    ['MP3', padded(bytes('ID3', [4, 0])), 'mp3'],
  ])('%s', async (_, data, expected) => expect(await kind(data)).toBe(expected))

  it.each<[string, Uint8Array, FileKind]>([
    ['Word', zip(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']), 'docx'],
    ['Excel', zip(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml']), 'xlsx'],
    ['PowerPoint', zip(['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml']), 'pptx'],
    ['XPS', zip(['[Content_Types].xml', 'FixedDocSeq.fdseq', 'Documents/1/FixedDoc.fdoc']), 'xps'],
    ['OpenDocument text', zip(['content.xml', 'META-INF/manifest.xml'], 'application/vnd.oasis.opendocument.text'), 'odt'],
    ['OpenDocument spreadsheet', zip(['content.xml'], 'application/vnd.oasis.opendocument.spreadsheet'), 'ods'],
    ['OpenDocument presentation', zip(['content.xml'], 'application/vnd.oasis.opendocument.presentation'), 'odp'],
    ['EPUB', zip(['META-INF/container.xml'], 'application/epub+zip'), 'epub'],
    ['Keynote', zip(['preview.jpg', 'Index/Document.iwa', 'Index/TemplateSlide-1.iwa', 'Index/Slide-2.iwa', 'Metadata/Properties.plist']), 'keynote'],
    ['Keynote 2009', zip(['index.apxl', 'QuickLook/Thumbnail.jpg']), 'keynote'],
    ['a plain ZIP', zip(['photo.jpg', 'notes.txt']), 'zip'],
  ])('%s', async (_, data, expected) => expect(await kind(data)).toBe(expected))

  it.each<[string, Uint8Array, FileKind]>([
    ['Word 97–2003', compound(['WordDocument', '1Table', '\u0005SummaryInformation']), 'doc'],
    ['Excel 97–2003', compound(['Workbook', '\u0005SummaryInformation']), 'xls'],
    ['PowerPoint 97–2003', compound(['PowerPoint Document', 'Current User']), 'ppt'],
    ['Outlook message', compound(['__properties_version1.0', '__substg1.0_0037001F', '__substg1.0_1000001F', '__nameid_version1.0']), 'msg'],
    ['password-protected Word', compound(['EncryptionInfo', 'EncryptedPackage', '\u0006DataSpaces']), 'protected-office'],
    // More entries than one directory sector holds: the directory's chain is followed
    ['a long directory', compound(['a', 'b', 'c', 'd', 'e', 'f', 'WordDocument']), 'doc'],
    ['something else', compound(['Contents', 'Other']), 'unknown'],
  ])('%s', async (_, data, expected) => expect(await kind(data)).toBe(expected))

  it('tells emails from other text', async () => {
    const email = 'Return-Path: <a@example.com>\r\nReceived: from mail.example.com\r\n\tby mx.example.org\r\nFrom: Ana <a@example.com>\r\nTo: b@example.org\r\nSubject: Hello\r\nDate: Mon, 1 Dec 2026 10:00:00 +0000\r\n\r\nHi!\r\n'
    expect(await kind(bytes(email))).toBe('eml')
    expect(await kind(bytes('name,amount\nAna,12\n'))).toBe('text')
    expect(await kind(bytes('\uFEFFFrom here to there: a note\n'))).toBe('text')
    expect(await kind(bytes('Größe: 12 € — ok\n'))).toBe('text')
    expect(await kind(bytes([0x00, 0x01, 0x02, 0xFF, 0x10]))).toBe('unknown')
    expect(await kind(new Uint8Array(0))).toBe('unknown')
  })
})

describe('camera RAW photos', () => {
  // A little-endian TIFF whose first directory has these tags
  function tiffWith(tags: number[], marker = [0, 0]): Uint8Array {
    const out = new Uint8Array(2048)
    const view = new DataView(out.buffer)
    out.set([0x49, 0x49, 0x2A, 0x00, 0x10, 0, 0, 0, ...marker])
    view.setUint16(16, tags.length, true)
    tags.forEach((tag, i) => view.setUint16(18 + i * 12, tag, true))
    return out
  }

  it.each<[string, Uint8Array, string]>([
    ['Fujifilm RAF', padded(bytes('FUJIFILMCCD-RAW 0201FF383501')), 'DSCF1574.RAF'],
    ['Canon CR3', ftyp('crx ', 'crx ', 'isom'), 'IMG_0001.CR3'],
    ['Canon CR2', tiffWith([0x0100], [0x43, 0x52]), 'IMG_0001.CR2'],
    ['Olympus ORF', padded(bytes('IIRO', [8, 0, 0, 0])), 'P1010001.ORF'],
    ['Panasonic RW2', padded(bytes('IIU\0', [8, 0, 0, 0])), 'P1000001.RW2'],
    ['Sigma X3F', padded(bytes('FOVb')), 'SDIM0001.X3F'],
    ['Nikon NEF (a TIFF inside)', tiffWith([0x0100, 0x010F]), 'DSC_0001.NEF'],
    ['DNG, even without its extension', tiffWith([0x0100, 0xC612]), 'photo'],
  ])('%s', async (_, data, name) => expect(await detect(bytesSource(data), name)).toMatchObject({ kind: 'raw', extensionMatches: name !== 'photo' }))

  it('leaves ordinary TIFF files alone', async () => {
    expect(await kind(tiffWith([0x0100, 0x0101]), 'scan.tif')).toBe('tiff')
    expect(await kind(tiffWith([0x0100, 0x0101]), 'scan')).toBe('tiff')
  })
})

describe('Pages and Numbers', () => {
  const pages = zip(['preview.jpg', 'Index/Document.iwa', 'Index/CalculationEngine-1.iwa', 'Metadata/Properties.plist'])
  const numbers = zip(['preview.jpg', 'Index/Document.iwa', 'Index/Tables/DataList.iwa', 'Metadata/Properties.plist'])

  it('trusts the extension, as their parts can be the same', async () => {
    expect(await detect(bytesSource(numbers), 'Report.pages')).toEqual({ kind: 'pages', extension: 'pages', extensionMatches: true, sure: true })
    expect(await detect(bytesSource(pages), 'Budget.numbers')).toEqual({ kind: 'numbers', extension: 'numbers', extensionMatches: true, sure: true })
  })

  it('guesses, and says so, without one', async () => {
    expect(await detect(bytesSource(pages), 'download')).toEqual({ kind: 'pages', extension: '', extensionMatches: false, sure: false })
    expect(await detect(bytesSource(numbers), 'attachment.zip')).toEqual({ kind: 'numbers', extension: 'zip', extensionMatches: false, sure: false })
  })
})

describe('names', () => {
  it('reads the extension, in lower case', () => {
    expect(extensionOf('IMG_0001.HEIC')).toBe('heic')
    expect(extensionOf('archive.tar.gz')).toBe('gz')
    expect(extensionOf('C:\\Users\\me\\winmail.dat')).toBe('dat')
    expect(extensionOf('README')).toBe('')
    expect(extensionOf('.bashrc')).toBe('')
    expect(extensionOf('folder.v2/file')).toBe('')
  })

  it('notices a wrong or missing extension', async () => {
    const jpeg = padded(bytes([0xFF, 0xD8, 0xFF, 0xE0]))
    expect(await detect(bytesSource(jpeg), 'photo.JPG')).toMatchObject({ kind: 'jpeg', extensionMatches: true })
    expect(await detect(bytesSource(jpeg), 'photo.png')).toMatchObject({ kind: 'jpeg', extension: 'png', extensionMatches: false })
    expect(await detect(bytesSource(jpeg), 'photo')).toMatchObject({ kind: 'jpeg', extension: '', extensionMatches: false })
    const tnef = padded(bytes([0x78, 0x9F, 0x3E, 0x22]))
    expect(await detect(bytesSource(tnef), 'winmail.dat')).toMatchObject({ kind: 'tnef', extensionMatches: true })
  })

  it('reads a File the same way, a piece at a time', async () => {
    const docx = zip(['[Content_Types].xml', 'word/document.xml'])
    const file = new Blob([docx as BlobPart])
    expect(await detect(blobSource(file), 'letter')).toMatchObject({ kind: 'docx' })
  })
})
