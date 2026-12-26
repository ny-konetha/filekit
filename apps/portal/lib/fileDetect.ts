// What a file really is, from its first bytes and, for ZIP and older Microsoft files,
// the names of the parts inside: not from its name, which can be wrong or missing.
// It all runs in the browser and reads only small pieces of the file, so even big
// files are recognised at once and nothing is uploaded.
//
// Formats, from their published descriptions:
// - ZIP: PKWARE's APPNOTE (local headers, central directory, end record)
// - Older Microsoft files (.doc, .xls, .ppt, .msg): [MS-CFB], the compound file format
// - TNEF (winmail.dat): [MS-OXTNEF], whose files start with 0x223E9F78
// - HEIC and AVIF: ISO base media files, told apart by their "ftyp" brands
// - Camera RAW: Fujifilm ("FUJIFILMCCD-RAW"), Canon CR3 (ftyp "crx ") and CR2 (TIFF
//   marked "CR"), Olympus, Panasonic and Sigma by their first bytes; DNG by its version
//   tag; the other TIFF-based ones (Nikon, Sony, Pentax…) only by their extension
// Apple's Pages, Numbers and Keynote files have no published description: they're ZIP
// files, recognised by the parts in them (checked on real files from iCloud, 2026).

export type FileKind =
  | 'jpeg' | 'png' | 'gif' | 'webp' | 'bmp' | 'tiff' | 'heic' | 'avif' | 'raw'
  | 'pdf'
  | 'docx' | 'xlsx' | 'pptx' | 'doc' | 'xls' | 'ppt' | 'protected-office'
  | 'pages' | 'numbers' | 'keynote'
  | 'odt' | 'ods' | 'odp' | 'rtf' | 'epub' | 'xps'
  | 'tnef' | 'msg' | 'eml'
  | 'zip' | 'rar' | '7z'
  | 'exe' | 'mp4' | 'mov' | 'mp3'
  | 'text'
  | 'unknown'

/** The extensions each kind of file normally has, the usual one first. */
export const KIND_EXTENSIONS: Record<FileKind, string[]> = {
  'jpeg': ['jpg', 'jpeg', 'jpe', 'jfif'],
  'png': ['png'],
  'gif': ['gif'],
  'webp': ['webp'],
  'bmp': ['bmp', 'dib'],
  'tiff': ['tif', 'tiff'],
  'heic': ['heic', 'heif', 'hif'],
  'avif': ['avif'],
  'raw': ['raf', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'dng', 'orf', 'rw2', 'pef', 'srw', 'raw', 'rwl', '3fr', 'erf', 'kdc', 'mos', 'iiq', 'x3f'],
  'pdf': ['pdf'],
  'docx': ['docx', 'docm', 'dotx', 'dotm'],
  'xlsx': ['xlsx', 'xlsm', 'xltx', 'xltm'],
  'pptx': ['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm'],
  'doc': ['doc', 'dot'],
  'xls': ['xls', 'xlt'],
  'ppt': ['ppt', 'pps', 'pot'],
  'protected-office': ['docx', 'xlsx', 'pptx', 'docm', 'xlsm', 'pptm', 'doc', 'xls', 'ppt'],
  'pages': ['pages'],
  'numbers': ['numbers'],
  'keynote': ['key'],
  'odt': ['odt', 'ott'],
  'ods': ['ods', 'ots'],
  'odp': ['odp', 'otp'],
  'rtf': ['rtf'],
  'epub': ['epub'],
  'xps': ['xps', 'oxps'],
  'tnef': ['dat'],
  'msg': ['msg'],
  'eml': ['eml'],
  'zip': ['zip'],
  'rar': ['rar'],
  '7z': ['7z'],
  'exe': ['exe', 'dll', 'scr', 'com'],
  'mp4': ['mp4', 'm4v', 'm4a'],
  'mov': ['mov', 'qt'],
  'mp3': ['mp3'],
  'text': ['txt', 'text', 'csv', 'tsv', 'log', 'md', 'json', 'xml', 'html', 'htm', 'ini', 'cfg', 'conf', 'yaml', 'yml', 'srt', 'vcf', 'ics'],
  'unknown': [],
}

export interface Detection {
  kind: FileKind
  /** The name's extension, lower case, without the dot; '' if it has none */
  extension: string
  /** Whether that extension is one this kind of file normally has */
  extensionMatches: boolean
  /** false when the parts inside fit more than one kind, and the likelier one was chosen */
  sure: boolean
}

/** Random access to a file's bytes: a File in the browser, a byte array in tests. */
export interface ByteSource {
  size: number
  read: (start: number, end: number) => Promise<Uint8Array>
}

export function blobSource(blob: Blob): ByteSource {
  return { size: blob.size, read: async (start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer()) }
}

export function bytesSource(bytes: Uint8Array): ByteSource {
  return { size: bytes.length, read: async (start, end) => bytes.subarray(start, Math.min(end, bytes.length)) }
}

const HEAD_BYTES = 4096

export function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : ''
}

export async function detectFile(file: File): Promise<Detection> {
  return detect(blobSource(file), file.name)
}

export async function detect(source: ByteSource, name: string): Promise<Detection> {
  const extension = extensionOf(name)
  const head = await source.read(0, Math.min(source.size, HEAD_BYTES))
  const found = await kindOf(source, head, extension)
  const kind = typeof found === 'string' ? found : found.kind
  const sure = typeof found === 'string' ? true : found.sure
  return { kind, extension, extensionMatches: KIND_EXTENSIONS[kind].includes(extension), sure }
}

type Found = FileKind | { kind: FileKind, sure: boolean }

async function kindOf(source: ByteSource, head: Uint8Array, extension: string): Promise<Found> {
  const starts = (bytes: number[] | string, at = 0) => {
    const list = typeof bytes === 'string' ? [...bytes].map(c => c.charCodeAt(0)) : bytes
    return head.length >= at + list.length && list.every((b, i) => head[at + i] === b)
  }

  if (starts([0xFF, 0xD8, 0xFF]))
    return 'jpeg'
  if (starts([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
    return 'png'
  if (starts('GIF87a') || starts('GIF89a'))
    return 'gif'
  if (starts('RIFF') && starts('WEBP', 8))
    return 'webp'
  if (starts('FUJIFILMCCD-RAW') || starts('IIRO') || starts('IIRS') || starts('MMOR') || starts('IIU\0') || starts('FOVb'))
    return 'raw'
  if (starts('II*\0') || starts('MM\0*')) {
    // Most cameras' RAW files are TIFF files inside
    if (starts('CR', 8) || RAW_ON_TIFF.has(extension) || hasDngVersion(head))
      return 'raw'
    return 'tiff'
  }
  if (starts('BM') && head.length >= 14 && readU32(head, 2) === source.size)
    return 'bmp'
  if (starts('ftyp', 4)) {
    const media = mediaKind(head)
    if (media)
      return media
  }
  if (pdfStart(head))
    return 'pdf'
  if (starts('{\\rtf'))
    return 'rtf'
  if (starts([0x78, 0x9F, 0x3E, 0x22]))
    return 'tnef'
  if (starts('Rar!\x1A\x07'))
    return 'rar'
  if (starts([0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C]))
    return '7z'
  if (starts('PK\x03\x04') || starts('PK\x05\x06'))
    return zipKind(source, head, extension)
  if (starts([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]))
    return compoundKind(source, head)
  if (starts('MZ'))
    return 'exe'
  if (starts('ID3'))
    return 'mp3'
  if (emailStart(head))
    return 'eml'
  if (isText(head))
    return 'text'
  return 'unknown'
}

function readU16(bytes: Uint8Array, at: number): number {
  return bytes[at]! | (bytes[at + 1]! << 8)
}

function readU32(bytes: Uint8Array, at: number): number {
  return (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0
}

function ascii(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, to))
}

// ---------- Photos, videos ----------

// RAW formats built on TIFF that can't be told from a TIFF by their first bytes
const RAW_ON_TIFF = new Set(['nef', 'nrw', 'arw', 'srf', 'sr2', 'pef', 'srw', 'raw', 'rwl', '3fr', 'erf', 'kdc', 'mos', 'iiq', 'dng', 'cr2'])
const DNG_VERSION_TAG = 0xC612

/** Whether a TIFF's first directory has the tag that makes it a DNG (Adobe's RAW format). */
function hasDngVersion(head: Uint8Array): boolean {
  const little = head[0] === 0x49
  const u16 = (at: number) => little ? readU16(head, at) : (head[at]! << 8) | head[at + 1]!
  const u32 = (at: number) => little ? readU32(head, at) : ((head[at]! << 24) | (head[at + 1]! << 16) | (head[at + 2]! << 8) | head[at + 3]!) >>> 0
  const directory = u32(4)
  if (directory + 2 > head.length)
    return false
  const count = u16(directory)
  for (let i = 0; i < count && directory + 2 + i * 12 + 2 <= head.length; i++) {
    if (u16(directory + 2 + i * 12) === DNG_VERSION_TAG)
      return true
  }
  return false
}

const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1'])
const MP4_BRANDS = new Set(['isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'M4V ', 'M4A ', 'dash', 'f4v '])

/** An ISO base media file, by its main and compatible brands. */
function mediaKind(head: Uint8Array): FileKind | null {
  const boxSize = Math.min(readU32(head, 0), head.length)
  const brands = [ascii(head, 8, 12)]
  for (let at = 16; at + 4 <= boxSize; at += 4)
    brands.push(ascii(head, at, at + 4))
  if (brands[0] === 'crx ')
    return 'raw' // Canon CR3
  if (brands.some(b => b === 'avif' || b === 'avis'))
    return 'avif'
  if (brands.some(b => HEIF_BRANDS.has(b)))
    return 'heic'
  if (brands[0] === 'qt  ')
    return 'mov'
  if (brands.some(b => MP4_BRANDS.has(b)))
    return 'mp4'
  return null
}

/** "%PDF-" may come after a little rubbish, which readers accept: up to 1024 bytes in. */
function pdfStart(head: Uint8Array): boolean {
  return ascii(head, 0, Math.min(head.length, 1024)).includes('%PDF-')
}

// ---------- ZIP files: Office, OpenDocument, Apple, EPUB, XPS ----------

const MAX_ZIP_DIRECTORY = 16 * 1024 * 1024

async function zipKind(source: ByteSource, head: Uint8Array, extension: string): Promise<Found> {
  // OpenDocument and EPUB files start with a stored "mimetype" part that says what they are
  if (ascii(head, 30, 38) === 'mimetype' && readU16(head, 8) === 0) {
    const length = Math.min(readU32(head, 18), 100)
    const start = 30 + readU16(head, 26) + readU16(head, 28)
    const type = ascii(head, start, start + length)
    if (type === 'application/epub+zip')
      return 'epub'
    if (type.startsWith('application/vnd.oasis.opendocument.text'))
      return 'odt'
    if (type.startsWith('application/vnd.oasis.opendocument.spreadsheet'))
      return 'ods'
    if (type.startsWith('application/vnd.oasis.opendocument.presentation'))
      return 'odp'
  }

  const names = await zipNames(source)
  if (!names)
    return 'zip'
  const has = (name: string) => names.includes(name)
  const any = (test: (name: string) => boolean) => names.some(test)

  if (has('[Content_Types].xml')) {
    if (any(n => n.startsWith('word/')))
      return 'docx'
    if (any(n => n.startsWith('xl/')))
      return 'xlsx'
    if (any(n => n.startsWith('ppt/')))
      return 'pptx'
    if (any(n => n.endsWith('.fdseq')))
      return 'xps'
  }
  if (any(n => n.endsWith('.fdseq')))
    return 'xps'

  // Apple: the current format keeps its parts in Index/ (or Index.zip); the 2009 one
  // has index.xml (Pages, Numbers) or index.apxl (Keynote)
  const apple = any(n => n.startsWith('Index/')) || has('Index.zip') || has('index.xml') || has('index.apxl') || has('index.xml.gz') || has('index.apxl.gz')
  if (apple) {
    if (any(n => /^Index\/(?:Template)?Slide/.test(n)) || has('index.apxl') || has('index.apxl.gz'))
      return 'keynote'
    // Pages and Numbers have the same parts; a Pages document with a table has Index/Tables/ too
    if (extension === 'pages' || extension === 'numbers')
      return extension
    return { kind: any(n => n.startsWith('Index/Tables/')) ? 'numbers' : 'pages', sure: false }
  }
  return 'zip'
}

/** The names of the parts in a ZIP file, from its central directory at the end. */
async function zipNames(source: ByteSource): Promise<string[] | null> {
  const tailStart = Math.max(0, source.size - (22 + 0xFFFF))
  const tail = await source.read(tailStart, source.size)
  let end = -1
  for (let at = tail.length - 22; at >= 0; at--) {
    if (tail[at] === 0x50 && tail[at + 1] === 0x4B && tail[at + 2] === 0x05 && tail[at + 3] === 0x06) {
      end = at
      break
    }
  }
  if (end < 0)
    return null
  const size = readU32(tail, end + 12)
  const offset = readU32(tail, end + 16)
  // ZIP64 (over 4 GB, or very many parts) isn't read: the name decides then
  if (size === 0xFFFFFFFF || offset === 0xFFFFFFFF || size > MAX_ZIP_DIRECTORY || offset + size > source.size)
    return null
  const directory = await source.read(offset, offset + size)
  const decoder = new TextDecoder()
  const names: string[] = []
  for (let at = 0; at + 46 <= directory.length && readU32(directory, at) === 0x02014B50;) {
    const nameLength = readU16(directory, at + 28)
    names.push(decoder.decode(directory.subarray(at + 46, at + 46 + nameLength)))
    at += 46 + nameLength + readU16(directory, at + 30) + readU16(directory, at + 32)
  }
  return names
}

// ---------- Older Microsoft files: Word, Excel, PowerPoint, Outlook ----------

const END_OF_CHAIN = 0xFFFFFFFE
const MAX_DIRECTORY_ENTRIES = 4096

async function compoundKind(source: ByteSource, head: Uint8Array): Promise<FileKind> {
  const names = await compoundNames(source, head).catch(() => null)
  if (!names)
    return 'unknown'
  const has = (name: string) => names.includes(name)
  if (has('EncryptionInfo') && has('EncryptedPackage'))
    return 'protected-office'
  if (names.some(n => n.startsWith('__substg1.0_')) || has('__properties_version1.0'))
    return 'msg'
  if (has('WordDocument'))
    return 'doc'
  if (has('Workbook') || has('Book'))
    return 'xls'
  if (has('PowerPoint Document'))
    return 'ppt'
  return 'unknown'
}

/** The names in a compound file's directory: its streams and storages. */
async function compoundNames(source: ByteSource, head: Uint8Array): Promise<string[] | null> {
  if (head.length < 512)
    return null
  const shift = readU16(head, 30)
  if (shift !== 9 && shift !== 12)
    return null
  const sectorSize = 1 << shift
  const sector = (n: number) => source.read(512 + n * sectorSize, 512 + (n + 1) * sectorSize)
  const sectorCount = Math.ceil((source.size - 512) / sectorSize)

  // Where the allocation table is: 109 places in the header, then a chain of more
  const fatSectors: number[] = []
  for (let i = 0; i < 109; i++)
    fatSectors.push(readU32(head, 76 + i * 4))
  let difat = readU32(head, 68)
  for (let guard = 0; difat < sectorCount && guard < sectorCount; guard++) {
    const bytes = await sector(difat)
    for (let at = 0; at < sectorSize - 4; at += 4)
      fatSectors.push(readU32(bytes, at))
    difat = readU32(bytes, sectorSize - 4)
  }
  const fatCount = readU32(head, 44)
  const fatParts = await Promise.all(fatSectors.filter(n => n < sectorCount).slice(0, fatCount).map(sector))

  const next = (n: number) => {
    const perSector = sectorSize / 4
    const part = fatParts[Math.floor(n / perSector)]
    return part ? readU32(part, (n % perSector) * 4) : END_OF_CHAIN
  }

  // Follow the directory's chain of sectors: 128 bytes an entry, the name first
  const names: string[] = []
  const seen = new Set<number>()
  for (let n = readU32(head, 48); n < sectorCount && !seen.has(n) && names.length < MAX_DIRECTORY_ENTRIES; n = next(n)) {
    seen.add(n)
    const bytes = await sector(n)
    for (let at = 0; at + 128 <= bytes.length; at += 128) {
      const length = readU16(bytes, at + 64)
      if (length >= 2 && length <= 64 && bytes[at + 66] !== 0)
        names.push(new TextDecoder('utf-16le').decode(bytes.subarray(at, at + length - 2)))
    }
  }
  return names.length ? names : null
}

// ---------- Text: emails and plain text ----------

const EMAIL_HEADERS = ['from', 'to', 'subject', 'date', 'received', 'return-path', 'message-id', 'mime-version', 'delivered-to', 'reply-to', 'cc', 'content-type']

/** An email saved as a file: header lines ("Name: value") with From and a subject, date or MIME version among them. */
function emailStart(head: Uint8Array): boolean {
  if (!isText(head))
    return false
  const lines = new TextDecoder().decode(head).split(/\r?\n/)
  const headers = new Set<string>()
  for (const line of lines) {
    if (line === '')
      break
    if (/^[ \t]/.test(line))
      continue // a header continued
    const match = /^([\w-]+):/.exec(line)
    if (!match)
      return false
    headers.add(match[1]!.toLowerCase())
  }
  const known = [...headers].filter(h => EMAIL_HEADERS.includes(h)).length
  return headers.has('from') && (headers.has('subject') || headers.has('date') || headers.has('mime-version')) && known >= 3
}

/** UTF-8 (or plain ASCII) without control characters other than tabs and line breaks. */
function isText(head: Uint8Array): boolean {
  if (head.length === 0)
    return false
  let bytes = head
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF)
    bytes = bytes.subarray(3)
  // The last character may be cut in half by the 4 KB limit
  for (let cut = 0; cut < 4; cut++) {
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, bytes.length - cut))
      return !/[\0-\x08\x0E-\x1F\x7F]/.test(text)
    }
    catch {}
  }
  return false
}
