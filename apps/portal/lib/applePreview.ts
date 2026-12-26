// The picture of the first page that Pages, Numbers and Keynote save in their files:
// preview.jpg in the current format, QuickLook/Thumbnail.jpg in the 2009 one. It's
// taken out in the browser (fflate, loaded on use), so nothing is uploaded.

const PREVIEWS = ['preview.jpg', 'QuickLook/Thumbnail.jpg']
const MAX_FILE = 300 * 1024 * 1024 // the whole file is read; bigger ones get no preview

/** The first page as a JPG, or null if the file has none. */
export async function applePreview(file: Blob): Promise<Blob | null> {
  if (file.size > MAX_FILE)
    return null
  const { unzipSync } = await import('fflate')
  try {
    const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: part => PREVIEWS.includes(part.name) })
    const found = PREVIEWS.map(name => parts[name]).find(part => part?.length)
    return found ? new Blob([found as BlobPart], { type: 'image/jpeg' }) : null
  }
  catch {
    return null // damaged, or not a ZIP after all
  }
}
