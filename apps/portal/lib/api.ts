// Helpers for calling the Filekit APIs with $fetch.

import { msg, t, translateMessage } from '@/lib/i18n'

// What the APIs answer when something is wrong, for translating (English is shown
// as it arrives). More specific ones first.
export const API_MESSAGES = [
  msg('No face was found in this photo. Use a photo where your face is clearly visible, looking at the camera.'),
  msg('This PDF is password-protected. Remove the password and try again.'),
  msg('This PDF is password-protected. Remove the password (Unlock PDF) and try again.'),
  msg('\'{name}\' is password-protected. Remove the password and try again.'),
  msg('Could not read this PDF. Is it a valid PDF?'),
  msg('Could not read the PDF file'),
  msg('Could not read image \'{name}\''),
  msg('Could not read \'{name}\'. Is it a valid PDF?'),
  msg('No clear subject was found in this image. Try a photo where it stands out more.'),
  msg('The image is too large; the limit is {max} megapixels'),
  msg('This Word file is password-protected. Remove the password in Word and try again.'),
  msg('This Word file has web pages embedded in it, which can\'t be converted. Open it in Word, save it again as .docx, and try again.'),
  msg('This document is too complex to convert. Try splitting it into smaller files.'),
  msg('Could not read this Word file. Is it a valid .docx or .doc file?'),
  msg('Expected a Word file'),
  msg('This PowerPoint file is password-protected. Remove the password in PowerPoint and try again.'),
  msg('Could not read this PowerPoint file. Is it a valid .pptx or .ppt file?'),
  msg('Expected a PowerPoint file'),
  msg('This Excel file is password-protected. Remove the password in Excel and try again.'),
  msg('Could not read this Excel file. Is it a valid .xlsx or .xls file?'),
  msg('Expected an Excel file'),
  msg('Keynote presentations can\'t be converted yet. Open it in Keynote or at icloud.com, and export it as PowerPoint or PDF.'),
  msg('This document is password-protected. Remove the password and try again.'),
  msg('Could not read this document. Is it a valid OpenDocument (.odt, .ods, .odp), RTF, Pages or Numbers file?'),
  msg('Expected an OpenDocument, RTF, Pages or Numbers file'),
  msg('Could not create the PDF'),
  msg('Could not compress this PDF'),
  msg('Could not merge \'{name}\''),
  msg('Could not process this PDF'),
  msg('Could not process image: {error}'),
  msg('Could not process PDF: {error}'),
  msg('The compressed PDF is still too large to download ({size} MB). Split the PDF first.'),
  msg('The compressed PDF is still too large to download ({size} MB). Try the Strong level.'),
  msg('The result is too large to download ({size} MB). Try merging fewer files at a time.'),
  msg('The result is too large to download ({size} MB). Try extracting fewer pages.'),
  msg('The result is too large to download ({size} MB). Try splitting fewer pages at a time.'),
  msg('The result is too large to download. Try compressing the PDF first.'),
  msg('That password isn\'t right. Check it and try again.'),
  msg('This PDF needs a password to open. Enter it to unlock the file.'),
  msg('Enter a password'),
  msg('The password is too long (at most {max} characters)'),
  msg('This PDF already has a password. Unlock it first, then protect it again.'),
  msg('This PDF isn\'t protected: it has no password or restrictions to remove.'),
  msg('\'{name}\' has no pages'),
  msg('PDF has no pages'),
  msg('PDF has {count} pages; the maximum is {max}'),
  msg('These PDFs have {count} pages in total; the maximum is {max}'),
  msg('This PDF has {count} scanned or Khmer pages, which need text recognition; the maximum is {max}. Split it into smaller parts first.'),
  msg('This PDF has too much Khmer text to convert at once. Split it into smaller parts first.'),
  msg('These images have too much Khmer text to convert at once. Convert fewer at a time.'),
  msg('This PDF has only one page, so there is nothing to split'),
  msg('Add at least two PDFs to merge'),
  msg('Too many files; the maximum is {max}'),
  msg('Too many images; the maximum is {max}'),
  msg('\'{part}\' is not a page range. Use page numbers like 1-3, 5, 8-'),
  msg('\'{part}\' is not a valid range'),
  msg('\'{part}\' is out of range: the PDF has {count} page'),
  msg('\'{part}\' is out of range: the PDF has {count} pages'),
  msg('Enter the pages to use, e.g. 1-3, 5'),
  msg('No text was found in the images'),
  msg('No text was found in the PDF'),
  msg('The files are too large; the limit is {max} MB'),
  msg('The file is too large; the limit is {max} MB'),
  msg('The uploaded file has expired. Please upload it again.'),
  msg('Uploaded file is empty'),
  msg('Files over {max} MB aren\'t supported here'),
  msg('Invalid upload reference'),
  msg('Expected an image file'),
  msg('Expected image files'),
  msg('Expected a PDF file'),
  msg('Expected PDF files'),
  msg('You\'ve made a lot of requests. Please wait a minute and try again.'),
  msg('You\'ve made a lot of requests. Please wait {count} minutes and try again.'),
]

export function isAbortError(err: any): boolean {
  return err?.name === 'AbortError' || err?.cause?.name === 'AbortError'
}

// FastAPI returns { detail: "..." } for 4xx errors; fall back to a generic message.
export function apiErrorMessage(err: any, fallback = t('Could not reach the service. Please try again.')): string {
  const detail = err?.data?.detail
  if (typeof detail === 'string')
    return translateMessage(detail, API_MESSAGES)
  if (err?.response)
    return t('Request failed ({status}).', { status: err.response.status })
  return fallback
}

/** The API's own error text, in English. With responseType: 'blob' it arrives as a Blob. */
export async function blobApiErrorText(err: any): Promise<string | null> {
  if (err?.data instanceof Blob) {
    try {
      const detail = JSON.parse(await err.data.text())?.detail
      if (typeof detail === 'string')
        return detail
    }
    catch {}
  }
  return null
}

export async function blobApiErrorMessage(err: any, fallback?: string): Promise<string> {
  const detail = await blobApiErrorText(err)
  return detail === null ? apiErrorMessage(err, fallback) : translateMessage(detail, API_MESSAGES)
}

// ---------- Sending files ----------
// Lambda takes at most ~6 MB per request (~4 MB of file once base64-encoded), and
// returns as much. Bigger files go to S3 first: the tool then gets a small
// placeholder for each, and sends big results back as a download link.
// (filekit_common/storage.py on the API side.) APIs on this computer (make dev) have
// no such limit and no S3, so they get every file directly.

export const DIRECT_LIMIT = 4 * 1024 * 1024
export const MAX_UPLOAD_SIZE = 50 * 1024 * 1024 // per tool call, in total
const UPLOAD_TYPE = 'application/x-filekit-upload'
const RESULT_TYPE = 'application/vnd.filekit.result+json'

interface PresignedUpload {
  key: string
  url: string
  fields: Record<string, string>
}

function isLocal(baseUrl: string) {
  return ['localhost', '127.0.0.1'].includes(new URL(baseUrl).hostname)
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
      throw serviceError(t('Uploading the file failed. Please try again.'))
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
    throw serviceError(t('The files are too large; the limit is {max} MB.', { max: MAX_UPLOAD_SIZE / 1024 / 1024 }))
  if (total > DIRECT_LIMIT && !isLocal(baseUrl))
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
    throw serviceError(t('Downloading the result failed. Please try again.'))
  return await res.blob()
}

// postFiles for tools that answer with JSON
export async function postFilesForJson<T>(options: Parameters<typeof postFiles>[0]): Promise<T> {
  return JSON.parse(await (await postFiles(options)).text()) as T
}
