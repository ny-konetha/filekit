import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { pdfFromEach } from '@/lib/pagePdfs'

const files = (count: number) => Array.from({ length: count }, (_, i) => new File([], String(100 + i)))
const apiError = (detail: string) => Object.assign(new Error('400'), { data: new Blob([JSON.stringify({ detail })]) })

// A one-page PDF as wide as the file's name says, to recognise it by
async function pageFor(file: File) {
  const pdf = await PDFDocument.create()
  pdf.addPage([Number(file.name), 200])
  return new Blob([await pdf.save() as Uint8Array<ArrayBuffer>])
}
const widths = async (pdf: Blob) => (await PDFDocument.load(await pdf.arrayBuffer())).getPages().map(page => page.getWidth())

describe('pdfFromEach', () => {
  it('keeps the order, whichever finishes first, with three at a time', async () => {
    let running = 0
    let most = 0
    const pdf = await pdfFromEach(files(7), async (file) => {
      most = Math.max(most, ++running)
      await new Promise(resolve => setTimeout(resolve, file.name === '100' ? 40 : 5))
      running--
      return pageFor(file)
    })
    expect(await widths(pdf)).toEqual([100, 101, 102, 103, 104, 105, 106])
    expect(most).toBe(3)
  })

  it('leaves out images without text', async () => {
    const pdf = await pdfFromEach(files(3), file => file.name === '101' ? Promise.reject(apiError('No text was found in the images')) : pageFor(file))
    expect(await widths(pdf)).toEqual([100, 102])
  })

  it('fails when no image has text, or for any other error', async () => {
    const noText = apiError('No text was found in the images')
    await expect(pdfFromEach(files(2), () => Promise.reject(noText))).rejects.toBe(noText)
    const broken = apiError('Could not read image \'a\'')
    await expect(pdfFromEach(files(2), file => file.name === '101' ? Promise.reject(broken) : pageFor(file))).rejects.toBe(broken)
  })
})
