// One PDF from several images, with one request per image: reading a full page takes
// the server many seconds, and a request may take 60 at most. They run side by side.

import { blobApiErrorText } from '@/lib/api'

const AT_ONCE = 3
// What the API answers for an image without text: that page is left out
const NO_TEXT = 'No text was found in the images'

export async function joinPdfs(pdfs: Blob[]): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib')
  const joined = await PDFDocument.create()
  joined.setCreator('Filekit')
  for (const pdf of pdfs) {
    const source = await PDFDocument.load(await pdf.arrayBuffer())
    for (const page of await joined.copyPages(source, source.getPageIndices()))
      joined.addPage(page)
  }
  return new Blob([await joined.save() as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}

/** `send` turns one file into a PDF; the pages are in the order of the files. */
export async function pdfFromEach(files: File[], send: (file: File) => Promise<Blob>): Promise<Blob> {
  const pdfs: (Blob | null)[] = files.map(() => null)
  let next = 0
  let noText: unknown = null
  let failed = false

  async function work() {
    while (next < files.length && !failed) {
      const index = next++
      try {
        pdfs[index] = await send(files[index]!)
      }
      catch (err) {
        if (await blobApiErrorText(err) !== NO_TEXT) {
          failed = true
          throw err
        }
        noText = err
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work))

  const found = pdfs.filter(pdf => pdf !== null)
  if (!found.length)
    throw noText
  return found.length === 1 ? found[0]! : await joinPdfs(found)
}
