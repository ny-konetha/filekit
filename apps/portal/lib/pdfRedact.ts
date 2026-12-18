// Redact PDF: really remove what's under the boxes, not just cover it.
//
// - Pages with boxes are replaced by a picture of the page with the boxes
//   painted in: no text, links or images are left on them.
// - The other pages keep their text. But a PDF page can drag parts of other
//   pages along (images in shared resources, links to pages, form fields,
//   private data of the app that made it), so they're copied with only what they
//   show themselves. A page that can't be cleaned for certain, or that has text
//   outside its visible area, becomes a picture.
// - Everything goes into a new file, so the old title, author, bookmarks,
//   attachments and earlier versions aren't in it.

import type { PDFDict, PDFDocument, PDFObject, PDFPage, PDFStream } from 'pdf-lib'
import { loadEditablePdf, savePdf } from '@/lib/pdfEdit'
import type { Box } from '@/lib/pdfOverlay'

export interface RedactBox extends Box {
  /** 1-based page number */
  page: number
}

export interface PagePicture {
  jpg: ArrayBuffer | Uint8Array
  /** Page size in points, as seen */
  width: number
  height: number
}

/** A page as a picture, with the boxes painted on it in black */
export type DrawPage = (page: number, boxes: Box[]) => Promise<PagePicture>

/**
 * Which of these pages have text outside their visible area. `uncropped` is a PDF
 * of just these pages, in this order, with the visible area made as large as can be.
 */
export type FindOffPageText = (uncropped: Blob, pages: number[]) => Promise<Set<number>>

/** Half the side of the uncropped pages, in points: the largest page PDF allows */
const UNCROPPED = 14_400

type PdfLib = typeof import('pdf-lib')

/** This page can't be copied without a risk of bringing hidden content along. */
class Unsafe extends Error {}

const PAGE_KEYS = new Set(['Type', 'Parent', 'MediaBox', 'CropBox', 'Rotate', 'UserUnit', 'Contents', 'Group', 'Resources'])
const RESOURCE_KEYS = ['Font', 'XObject', 'ExtGState', 'ColorSpace', 'Pattern', 'Shading']
/** Not needed to show a page, and able to hold or lead to anything */
const PRIVATE_KEYS = ['Metadata', 'PieceInfo', 'LastModified', 'StructParent', 'StructParents', 'OPI', 'Alternates', 'Ref', 'AF', 'Measure', 'PtData', 'AA']
const FOREIGN_TYPES = new Set(['Page', 'Pages', 'Catalog', 'StructElem', 'StructTreeRoot', 'Filespec', 'EmbeddedFile', 'ObjStm', 'OCG', 'OCMD'])

const FLAG_HIDDEN = 2
const FLAG_NO_VIEW = 32

class PageCleaner {
  private cleaned = new Set<PDFObject>()

  constructor(private lib: PdfLib, private pdf: PDFDocument) {}

  private name(value: string) {
    return this.lib.PDFName.of(value)
  }

  private get(dict: PDFDict, key: string): PDFObject | undefined {
    return dict.lookup(this.name(key))
  }

  private dict(value: PDFObject | undefined): PDFDict | undefined {
    return value instanceof this.lib.PDFDict ? value : undefined
  }

  private stream(value: PDFObject | undefined): PDFStream | undefined {
    return value instanceof this.lib.PDFStream ? value : undefined
  }

  private text(value: PDFObject | undefined): string | undefined {
    return value instanceof this.lib.PDFName ? value.decodeText() : undefined
  }

  /** Every /Name in a drawing: which of its resources it uses (a few too many at worst) */
  private names(stream: PDFStream): Set<string> {
    const { PDFRawStream, decodePDFRawStream } = this.lib
    let code: string
    try {
      const bytes = stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents()
      code = new TextDecoder('latin1').decode(bytes)
    }
    catch {
      throw new Unsafe('unreadable drawing')
    }
    const names = new Set<string>()
    for (const [, name] of code.matchAll(/\/([^\s()<>[\]{}/%]+)/g))
      names.add(name!.replace(/#([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))))
    return names
  }

  /** Resources with only what these drawings use. */
  private resources(source: PDFDict | undefined, drawings: PDFStream[]): PDFDict {
    const { PDFDict } = this.lib
    const used = new Set(drawings.flatMap(drawing => [...this.names(drawing)]))

    // Forms without resources of their own use these ones: count what they use too
    const forms = source && this.dict(this.get(source, 'XObject'))
    const seen = new Set<PDFObject>()
    for (let more = true; more && forms;) {
      more = false
      for (const [key] of forms.entries()) {
        const form = used.has(key.decodeText()) ? this.stream(forms.lookup(key)) : undefined
        if (!form || seen.has(form))
          continue
        seen.add(form)
        if (this.text(this.get(form.dict, 'Subtype')) === 'Form' && !this.get(form.dict, 'Resources')) {
          this.names(form).forEach(name => used.add(name))
          more = true
        }
      }
    }

    const result = PDFDict.withContext(this.pdf.context)
    for (const kind of RESOURCE_KEYS) {
      const entries = source && this.dict(this.get(source, kind))
      if (!entries)
        continue
      const kept = PDFDict.withContext(this.pdf.context)
      for (const [key, value] of entries.entries()) {
        if (!used.has(key.decodeText()))
          continue
        kept.set(key, value)
        const object = entries.lookup(key)
        if (kind === 'XObject' || kind === 'Pattern')
          this.drawing(this.stream(object))
        else if (kind === 'ExtGState')
          this.drawing(this.stream(this.maskForm(this.dict(object))))
      }
      result.set(this.name(kind), kept)
    }

    // Notes attached to parts of the drawing: the drawing names them, so leave them, but empty
    const properties = source && this.dict(this.get(source, 'Properties'))
    if (properties) {
      const kept = PDFDict.withContext(this.pdf.context)
      for (const [key] of properties.entries()) {
        if (!used.has(key.decodeText()))
          continue
        // Layers may be switched off; the settings saying so aren't copied
        if (/^OC/.test(this.text(this.get(properties.lookup(key, PDFDict), 'Type')) ?? ''))
          throw new Unsafe('layers')
        kept.set(key, PDFDict.withContext(this.pdf.context))
      }
      result.set(this.name('Properties'), kept)
    }
    return result
  }

  private maskForm(state: PDFDict | undefined): PDFObject | undefined {
    const mask = state && this.dict(this.get(state, 'SMask'))
    return mask && this.get(mask, 'G')
  }

  /** Clean a drawing used by a page (a form or pattern; images have no resources). */
  private drawing(stream: PDFStream | undefined) {
    if (!stream || this.cleaned.has(stream))
      return
    this.cleaned.add(stream)
    if (this.get(stream.dict, 'OC'))
      throw new Unsafe('layers')
    const resources = this.dict(this.get(stream.dict, 'Resources'))
    if (resources)
      stream.dict.set(this.name('Resources'), this.resources(resources, [stream]))
  }

  /** Links to websites, and the look of everything else (filled in fields, comments, stamps). */
  private annotations(page: PDFPage): PDFDict[] {
    const { PDFDict, PDFNumber } = this.lib
    const list = page.node.Annots()
    const kept: PDFDict[] = []
    for (let i = 0; i < (list?.size() ?? 0); i++) {
      const note = this.dict(list!.lookup(i))
      if (!note)
        continue
      const type = this.text(this.get(note, 'Subtype'))
      const flagged = this.get(note, 'F')
      const flags = flagged instanceof PDFNumber ? flagged.asNumber() : 0
      if (type === 'Popup' || flags & (FLAG_HIDDEN | FLAG_NO_VIEW))
        continue
      if (this.get(note, 'OC'))
        throw new Unsafe('layers')

      const copy = PDFDict.withContext(this.pdf.context)
      const keep = (...keys: string[]) => keys.forEach((key) => {
        const value = this.get(note, key)
        if (value)
          copy.set(this.name(key), value)
      })
      copy.set(this.name('Type'), this.name('Annot'))
      keep('Rect', 'F')

      if (type === 'Link') {
        const action = this.dict(this.get(note, 'A'))
        const uri = action && this.text(this.get(action, 'S')) === 'URI' && this.get(action, 'URI')
        if (!uri)
          continue // to a page of this PDF, or a file
        keep('Border', 'BS', 'C', 'H')
        const link = PDFDict.withContext(this.pdf.context)
        link.set(this.name('S'), this.name('URI'))
        link.set(this.name('URI'), uri)
        copy.set(this.name('Subtype'), this.name('Link'))
        copy.set(this.name('A'), link)
        kept.push(copy)
        continue
      }

      const looks = this.dict(this.get(note, 'AP'))
      const normal = looks && this.get(looks, 'N')
      let look = this.stream(normal)
      const states = look ? undefined : this.dict(normal)
      if (states) {
        const state = this.text(this.get(note, 'AS'))
        look = state ? this.stream(this.get(states, state)) : undefined
        if (!look)
          continue // an unticked box, say
      }
      if (!look) {
        // No look of its own: PDF readers may still draw something
        if (type === 'Widget' && !this.hasValue(note))
          continue
        throw new Unsafe('annotation without an appearance')
      }
      this.drawing(look)
      const looksCopy = PDFDict.withContext(this.pdf.context)
      looksCopy.set(this.name('N'), this.pdf.context.getObjectRef(look) ?? this.pdf.context.register(look))
      copy.set(this.name('Subtype'), this.name('Stamp'))
      copy.set(this.name('AP'), looksCopy)
      kept.push(copy)
    }
    return kept
  }

  private hasValue(field: PDFDict | undefined, depth = 0): boolean {
    if (!field || depth > 20)
      return false
    return !!this.get(field, 'V') || this.hasValue(this.dict(this.get(field, 'Parent')), depth + 1)
  }

  /** Last check, on everything the page leads to: drop private data, refuse parts of other pages. */
  private sweep(page: PDFDict) {
    const { PDFArray, PDFDict, PDFRef, PDFStream } = this.lib
    const seen = new Set<PDFObject>()
    const queue: PDFObject[] = [...page.entries()].flatMap(([key, value]) => key.decodeText() === 'Parent' ? [] : [value])
    while (queue.length) {
      let object: PDFObject | undefined = queue.pop()!
      if (object instanceof PDFRef)
        object = this.pdf.context.lookup(object)
      if (!object || seen.has(object))
        continue
      seen.add(object)
      if (object instanceof PDFArray) {
        queue.push(...object.asArray())
        continue
      }
      const dict = object instanceof PDFStream ? object.dict : object instanceof PDFDict ? object : undefined
      if (!dict)
        continue
      if (FOREIGN_TYPES.has(this.text(this.get(dict, 'Type')) ?? ''))
        throw new Unsafe('leads to another part of the PDF')
      for (const key of PRIVATE_KEYS)
        dict.delete(this.name(key))
      queue.push(...dict.values())
    }
  }

  /** Change a page so that copying it brings only what it shows. Throws Unsafe if that can't be done for certain. */
  clean(page: PDFPage) {
    const { PDFArray } = this.lib
    const { node } = page
    const contents = node.Contents()
    const drawings = (contents instanceof PDFArray ? contents.asArray().map(item => this.pdf.context.lookup(item)) : [contents])
      .map(item => this.stream(item))
      .filter(item => !!item)
    const resources = this.resources(node.Resources(), drawings)
    const notes = this.annotations(page)

    for (const [key] of node.entries()) {
      if (!PAGE_KEYS.has(key.decodeText()))
        node.delete(key)
    }
    node.set(this.name('Resources'), resources)
    if (notes.length)
      node.set(this.name('Annots'), this.pdf.context.obj(notes))
    this.sweep(node)
  }
}

/** A new PDF with everything under the boxes removed for good. */
export async function redactPdf(file: File, boxes: RedactBox[], drawPage: DrawPage, findOffPageText: FindOffPageText, action: string): Promise<Blob> {
  const lib = await import('pdf-lib')
  const source = await loadEditablePdf(file, action)
  const pages = source.getPages()
  const cleaner = new PageCleaner(lib, source)

  let asText: number[] = []
  for (const [index, page] of pages.entries()) {
    if (boxes.some(box => box.page === index + 1))
      continue
    try {
      cleaner.clean(page)
      asText.push(index)
    }
    catch {
      // Not only Unsafe: a damaged page can fail anywhere, and a picture is always safe
    }
  }

  if (asText.length) {
    const uncropped = await lib.PDFDocument.create({ updateMetadata: false })
    for (const copy of await uncropped.copyPages(source, asText)) {
      copy.setMediaBox(-UNCROPPED, -UNCROPPED, 2 * UNCROPPED, 2 * UNCROPPED)
      copy.setCropBox(-UNCROPPED, -UNCROPPED, 2 * UNCROPPED, 2 * UNCROPPED)
      uncropped.addPage(copy)
    }
    const hiding = await findOffPageText(await savePdf(uncropped), asText.map(index => index + 1))
    asText = asText.filter(index => !hiding.has(index + 1))
  }

  const result = await lib.PDFDocument.create({ updateMetadata: false })
  const copies = await result.copyPages(source, asText)
  for (const index of pages.keys()) {
    const copy = copies[asText.indexOf(index)]
    if (copy) {
      result.addPage(copy)
      continue
    }
    const picture = await drawPage(index + 1, boxes.filter(box => box.page === index + 1))
    const image = await result.embedJpg(picture.jpg)
    result.addPage([picture.width, picture.height]).drawImage(image, { x: 0, y: 0, width: picture.width, height: picture.height })
  }
  return savePdf(result)
}
