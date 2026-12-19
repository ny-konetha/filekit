import { afterEach, describe, expect, it, vi } from 'vitest'
import { DIRECT_LIMIT, MAX_UPLOAD_SIZE, postFiles } from '../lib/api'

// The API calls that sending a file of `size` bytes to `baseUrl` makes
async function callsFor(baseUrl: string, size: number) {
  const calls: string[] = []
  vi.stubGlobal('$fetch', async (url: string) => {
    calls.push(url)
    return url === '/uploads'
      ? { uploads: [{ key: 'uploads/1', url: 'https://storage.example', fields: {} }] }
      : new Blob(['%PDF'], { type: 'application/pdf' })
  })
  vi.stubGlobal('fetch', async () => new Response(null, { status: 204 }))
  await postFiles({ baseUrl, endpoint: '/word/to-pdf', files: [['file', new File([new Uint8Array(size)], 'a.docx')]] })
  return calls
}

describe('postFiles', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends small files directly and large ones through storage', async () => {
    expect(await callsFor('https://api.example', DIRECT_LIMIT)).toEqual(['/word/to-pdf'])
    expect(await callsFor('https://api.example', DIRECT_LIMIT + 1)).toEqual(['/uploads', '/word/to-pdf'])
  })

  it('sends large files directly to an API on this computer', async () => {
    expect(await callsFor('http://localhost:3002', DIRECT_LIMIT + 1)).toEqual(['/word/to-pdf'])
  })

  it('refuses files over the limit', async () => {
    await expect(callsFor('http://localhost:3002', MAX_UPLOAD_SIZE + 1)).rejects.toThrow('50 MB')
  })
})
