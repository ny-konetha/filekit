// Passing files from Open Any File to a tool, so they're loaded there with one click.
// They stay in this tab's memory: kept for the page they were meant for, taken by
// that page's file picker (FileDropzone) once, and forgotten after a short while if
// that page is never reached. Nothing is stored or uploaded.

import type { Detection, FileKind } from '@/lib/fileDetect'
import { KIND_EXTENSIONS } from '@/lib/fileDetect'
import { correctedName } from '@/lib/fileKinds'

const LIFETIME_MS = 60_000

let pending: { files: File[], path: string, until: number } | null = null

/** Keep files for the page at `path` (with its language prefix, as the router has it). */
export function handOff(files: File | File[], path: string, now = Date.now()) {
  pending = { files: Array.isArray(files) ? files : [files], path, until: now + LIFETIME_MS }
}

/** The files kept for this page, once; null if there are none, or they were for another page. */
export function takeHandoff(path: string, now = Date.now()): File[] | null {
  const kept = pending
  if (!kept || kept.until < now)
    pending = null
  if (!kept || kept.until < now || kept.path !== path)
    return null
  pending = null
  return kept.files
}

// What browsers call each kind the tools take: files from the picker carry the type
// their name suggests, which is wrong when the name is
const KIND_TYPES: Partial<Record<FileKind, string>> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
  heic: 'image/heic',
  avif: 'image/avif',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
}

/** The file as the tool should see it: with the right extension and type, whatever its name said. */
export function asDetected(file: File, found: Detection): File {
  const type = KIND_TYPES[found.kind]
  const extension = KIND_EXTENSIONS[found.kind][0]
  if (found.extensionMatches && (!type || file.type === type))
    return file
  const name = found.extensionMatches || !extension ? file.name : correctedName(file.name, found.extension, extension)
  return new File([file], name, { type: type ?? file.type, lastModified: file.lastModified })
}
