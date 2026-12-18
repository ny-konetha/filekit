import { deflateSync, inflateSync } from 'node:zlib'
import { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { findText, offPageText } from '@/lib/pdfFind'
import { type DrawPage, redactPdf } from '@/lib/pdfRedact'
import { makePdf, PAGES, readPages } from './pdf'

// The smallest JPG: the real picture is drawn by the browser
const JPG = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0))

const noneHidden = async () => new Set<number>()

function drawer() {
  const drawn: { page: number, boxes: number }[] = []
  const draw: DrawPage = async (page, boxes) => {
    drawn.push({ page, boxes: boxes.length })
    return { jpg: JPG, width: 600, height: 800 }
  }
  return { drawn, draw }
}

/** Everything in a PDF file that could be read, unpacked */
async function allContent(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
  const latin1 = (data: Uint8Array) => new TextDecoder('latin1').decode(data)
  const parts = [latin1(bytes)]
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    parts.push(object.toString())
    if (object instanceof PDFRawStream) {
      try {
        parts.push(latin1(inflateSync(object.contents)))
      }
      catch {
        parts.push(latin1(object.contents))
      }
    }
  }
  // Text is written as hex strings: <534543524554>
  const all = parts.join('\n')
  return all + all.replace(/<([0-9A-F]+)>/gi, (_, hex: string) => ` ${hex.replace(/../g, byte => String.fromCharCode(Number.parseInt(byte, 16)))} `)
}

const BOX = { x: 10, y: 10, width: 100, height: 20 }

/** Two pages sharing one resources dictionary, with every known way for page 2 to lead to page 1. */
async function trickyPdf(): Promise<File> {
  const pdf = await PDFDocument.create()
  const { context } = pdf
  pdf.setTitle('SECRET-TITLE')
  await pdf.attach(new TextEncoder().encode('SECRET-ATTACHED'), 'SECRET-FILE.txt')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const [one, two] = [pdf.addPage([600, 800]), pdf.addPage([600, 800])]
  one.drawText('SECRET-TEXT', { font })
  two.drawText('Public text', { font })

  const form = (text: string, extra = {}) => context.register(context.stream(`% ${text}`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10], ...extra }))
  const nested = form('PUBLIC-FORM', { Resources: { XObject: { Other: form('SECRET-NESTED') } }, PieceInfo: { App: PDFString.of('SECRET-PIECE') } })
  const pageTwo = two.node
  const resources = pageTwo.Resources()!
  const forms = context.obj({ Hidden: form('SECRET-SHARED-IMAGE'), Shown: nested })
  resources.set(PDFName.of('XObject'), forms)
  one.node.Resources()!.set(PDFName.of('XObject'), forms)
  pageTwo.set(PDFName.of('Contents'), context.obj([pageTwo.Contents()!, context.register(context.stream('/Shown Do'))].flatMap(item => 'asArray' in item ? (item as any).asArray() : [item])))

  pageTwo.set(PDFName.of('Metadata'), form('SECRET-METADATA'))
  pageTwo.set(PDFName.of('Annots'), context.obj([
    { Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: [one.ref, 'Fit'] },
    { Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], A: { S: 'URI', URI: PDFString.of('https://public.example') } },
    { Type: 'Annot', Subtype: 'Widget', Rect: [0, 0, 9, 9], V: PDFString.of('SECRET-VALUE'), Parent: { T: PDFString.of('SECRET-FIELD') }, P: one.ref, AP: { N: form('PUBLIC-LOOK') } },
    { Type: 'Annot', Subtype: 'Text', Rect: [0, 0, 9, 9], F: 2, Contents: PDFString.of('SECRET-COMMENT') },
  ]))
  return new File([await pdf.save() as BlobPart], 'tricky.pdf')
}

describe('redactPdf', () => {
  it('leaves nothing of a redacted page, even through the other pages', async () => {
    const file = await trickyPdf()
    const secrets = (text: string) => [...new Set(text.match(/SECRET-[A-Z-]+/g))]
    expect(secrets(await allContent(file)).length).toBeGreaterThan(8) // the check itself sees them

    const { drawn, draw } = drawer()
    const result = await redactPdf(file, [{ page: 1, ...BOX }], draw, noneHidden, 'x')
    expect(drawn).toEqual([{ page: 1, boxes: 1 }])
    const content = await allContent(result)
    expect(secrets(content)).toEqual([])
    // Page 2 still has all it showed
    for (const shown of ['Public text', 'PUBLIC-FORM', 'PUBLIC-LOOK', 'https://public.example'])
      expect(content).toContain(shown)
    const pages = await readPages(result)
    expect(pages.map(page => page.texts.map(t => t.text))).toEqual([[], ['Public text']])
  })

  it('keeps the size, rotation and order of the other pages', async () => {
    const file = await makePdf()
    const before = await readPages(file)
    const { draw } = drawer()
    const after = await readPages(await redactPdf(file, [{ page: 3, ...BOX }], draw, noneHidden, 'x'))
    expect(after.map(page => [page.width, page.height])).toEqual(before.map(page => [page.width, page.height]))
    expect(after).toHaveLength(PAGES.length)
  })

  it('makes a picture of pages with layers, which may be hidden', async () => {
    const pdf = await PDFDocument.create()
    pdf.addPage()
    const page = pdf.addPage()
    page.node.set(PDFName.of('Contents'), pdf.context.register(pdf.context.stream('/OC /Layer BDC EMC')))
    page.node.set(PDFName.of('Resources'), pdf.context.obj({ Properties: { Layer: { Type: 'OCG' } } }))
    const { drawn, draw } = drawer()
    await redactPdf(new File([await pdf.save() as BlobPart], 'a.pdf'), [{ page: 1, ...BOX }], draw, noneHidden, 'x')
    expect(drawn.map(d => d.page)).toEqual([1, 2])
  })

  it('makes a picture of pages it can\'t read', async () => {
    const pdf = await PDFDocument.create()
    pdf.addPage()
    const broken = PDFRawStream.of(pdf.context.obj({ Filter: 'Unknown' }) as any, deflateSync(Buffer.from('/Im Do')))
    pdf.addPage().node.set(PDFName.of('Contents'), pdf.context.register(broken))
    const { drawn, draw } = drawer()
    await redactPdf(new File([await pdf.save() as BlobPart], 'a.pdf'), [{ page: 1, ...BOX }], draw, noneHidden, 'x')
    expect(drawn.map(d => d.page)).toEqual([1, 2])
  })
})

it('makes a picture of pages with text outside the visible area', async () => {
  const pdf = await PDFDocument.create()
  pdf.addPage()
  for (const y of [400, 2000, 40]) // the last one is cropped away
    pdf.addPage([600, 800]).drawText('Maria', { x: 50, y })
  pdf.getPage(3).setCropBox(0, 100, 600, 700)
  const file = new File([await pdf.save() as BlobPart], 'a.pdf')
  const open = async (blob: Blob) => getDocument({ data: new Uint8Array(await blob.arrayBuffer()), verbosity: 0 })
  const task = await open(file)
  const { drawn, draw } = drawer()
  const result = await redactPdf(file, [{ page: 1, ...BOX }], draw, async (uncropped, pages) => {
    const wide = await open(uncropped)
    const found = await offPageText(await task.promise, await wide.promise, pages)
    await wide.destroy()
    return found
  }, 'x')
  await task.destroy()
  expect(drawn.map(d => d.page)).toEqual([1, 3, 4])
  expect((await allContent(result)).match(/Maria/g)).toHaveLength(1)
  // The page kept isn't left uncropped
  expect((await readPages(result))[1]).toMatchObject({ width: 600, height: 800 })
})

describe('findText', () => {
  async function find(query: string, lines: string[], rotate?: number) {
    const pdf = await PDFDocument.load(await (await makePdf([{ rotate }, {}])).arrayBuffer())
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    lines.forEach((line, i) => pdf.getPage(0).drawText(line, { x: 100, y: 600 - 40 * i, size: 20, font }))
    const task = getDocument({ data: await pdf.save(), verbosity: 0 })
    const found = await findText(await task.promise, query, text => font.widthOfTextAtSize(text, 10))
    await task.destroy()
    return { ...found, width: (text: string) => font.widthOfTextAtSize(text, 20) }
  }

  it('boxes just the words found, whatever the capitals and accents', async () => {
    const { boxes, matches, unsearchable, width } = await find('jose garcia', ['Dear José García, hello', 'JOSE GARCIA'])
    expect(matches).toBe(2)
    expect(unsearchable).toBe(1)
    const [box] = boxes
    expect(box!.page).toBe(1)
    expect(box!.x).toBeCloseTo(100 + width('Dear ') - 2, 0)
    expect(box!.x + box!.width).toBeCloseTo(100 + width('Dear José García') + 2, 0)
    // The baseline is 200 points from the top
    expect(box!.y).toBeLessThan(200 - 14)
    expect(box!.y + box!.height).toBeGreaterThan(203)
    expect(box!.height).toBeLessThan(27)
  })

  it('finds words running over two lines, with a box on each', async () => {
    const { boxes, matches } = await find('Ana Lopez', ['signed by Ana', 'Lopez today'])
    expect(matches).toBe(1)
    expect(boxes).toHaveLength(2)
  })

  it('follows the page rotation', async () => {
    const { boxes: [box] } = await find('hello', ['hello'], 90)
    expect(box!.height).toBeGreaterThan(box!.width)
    expect(box!.x).toBeLessThan(600)
    expect(box!.x + box!.width).toBeGreaterThan(600)
    expect(box!.y).toBeCloseTo(98, 0)
  })

  it('finds nothing for nothing', async () => {
    expect(await find('  ', ['a b'])).toMatchObject({ matches: 0, boxes: [] })
  })
})
