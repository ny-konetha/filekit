// Download several files as one ZIP, made in the browser (fflate, loaded on use).

export async function downloadZip(files: { name: string, blob: Blob }[], zipName: string): Promise<void> {
  const { zipSync } = await import('fflate')
  const entries: Record<string, Uint8Array> = {}
  for (const file of files) {
    let name = file.name
    for (let n = 2; name in entries; n++)
      name = file.name.replace(/(\.[^.]+)?$/, ` (${n})$1`)
    entries[name] = new Uint8Array(await file.blob.arrayBuffer())
  }
  // Images and PDFs are already compressed: store them as they are (level 0), which is much faster
  const zip = zipSync(entries, { level: 0 })
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }))
  const link = document.createElement('a')
  link.href = url
  link.download = zipName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
