// Helpers for calling the Filekit APIs with $fetch.

export function isAbortError(err: any): boolean {
  return err?.name === 'AbortError' || err?.cause?.name === 'AbortError'
}

// FastAPI returns { detail: "..." } for 4xx errors; fall back to a generic message.
export function apiErrorMessage(err: any, fallback = 'Could not reach the service. Please try again.'): string {
  const detail = err?.data?.detail
  if (typeof detail === 'string')
    return detail
  if (err?.response)
    return `Request failed (${err.response.status}).`
  return fallback
}

// For requests made with responseType: 'blob', the error body arrives as a Blob.
export async function blobApiErrorMessage(err: any, fallback?: string): Promise<string> {
  if (err?.data instanceof Blob) {
    try {
      const detail = JSON.parse(await err.data.text())?.detail
      if (typeof detail === 'string')
        return detail
    }
    catch {}
  }
  return apiErrorMessage(err, fallback)
}

// ---------- Sending files ----------
// Lambda takes at most ~6 MB per request (~4 MB of file once base64-encoded), and
// returns as much. Bigger files go to S3 first: the tool then gets a small
// placeholder for each, and sends big results back as a download link.
// (filekit_common/storage.py on the API side.)

export const DIRECT_LIMIT = 4 * 1024 * 1024
export const MAX_UPLOAD_SIZE = 50 * 1024 * 1024 // per tool call, in total
const UPLOAD_TYPE = 'application/x-filekit-upload'
const RESULT_TYPE = 'application/vnd.filekit.result+json'

interface PresignedUpload {
  key: string
  url: string
  fields: Record<string, string>
}

// An error shaped like a FastAPI one, so apiErrorMessage shows its text
function serviceError(detail: string) {
  return Object.assign(new Error(detail), { data: { detail } })
}

async function uploadToStorage(baseUrl: string, files: [string, File][], signal?: AbortSignal) {
  const { uploads } = await $fetch<{ uploads: PresignedUpload[] }>('/uploads', {
    baseURL: baseUrl,
    method: 'POST',
    body: { files: files.map(([, file]) => ({ name: file.name, size: file.size })) },
    signal,
  })
  await Promise.all(files.map(async ([, file], i) => {
    const upload = uploads[i]!
    const form = new FormData()
    for (const [name, value] of Object.entries(upload.fields))
      form.append(name, value)
    form.append('file', file) // S3 wants the file last
    const res = await fetch(upload.url, { method: 'POST', body: form, signal })
    if (!res.ok)
      throw serviceError('Uploading the file failed. Please try again.')
  }))
  return files.map(([field, file], i): [string, File] => [
    field,
    new File([JSON.stringify({ key: uploads[i]!.key, type: file.type })], file.name, { type: UPLOAD_TYPE }),
  ])
}

// POST files (multipart: [field name, file] pairs, plus text fields) to a tool and
// return its response body: the result file, or JSON to parse.
export async function postFiles(options: {
  baseUrl: string
  endpoint: string
  files: [string, File][]
  fields?: Record<string, string>
  signal?: AbortSignal
}): Promise<Blob> {
  const { baseUrl, endpoint, signal } = options
  let files = options.files
  const total = files.reduce((sum, [, file]) => sum + file.size, 0)
  if (total > MAX_UPLOAD_SIZE)
    throw serviceError(`The files are too large; the limit is ${MAX_UPLOAD_SIZE / 1024 / 1024} MB.`)
  if (total > DIRECT_LIMIT)
    files = await uploadToStorage(baseUrl, files, signal)

  const body = new FormData()
  for (const [field, file] of files)
    body.append(field, file)
  for (const [name, value] of Object.entries(options.fields ?? {}))
    body.append(name, value)
  const blob = await $fetch<Blob>(endpoint, { baseURL: baseUrl, method: 'POST', body, responseType: 'blob', signal })
  if (blob.type !== RESULT_TYPE)
    return blob

  // Too big to send back directly: download it from S3
  const { url } = JSON.parse(await blob.text()) as { url: string }
  const res = await fetch(url, { signal })
  if (!res.ok)
    throw serviceError('Downloading the result failed. Please try again.')
  return await res.blob()
}

// postFiles for tools that answer with JSON
export async function postFilesForJson<T>(options: Parameters<typeof postFiles>[0]): Promise<T> {
  return JSON.parse(await (await postFiles(options)).text()) as T
}
