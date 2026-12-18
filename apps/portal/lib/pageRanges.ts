// Page ranges typed by the user: "1-3, 5, 8-" (8- = page 8 to the end).
// The same rules as the API's parse_ranges (apps/api-convert/app/pdf_tools.py).

import { t } from '@/lib/i18n'

export type RangesResult = { pages: number[], error?: undefined } | { pages?: undefined, error: string }

const RANGE = /^(\d+)\s*(?:-\s*(\d*))?$/

/** The pages, 1-based, in the order given. Empty text means every page. */
export function parsePageRanges(text: string, pageCount: number): RangesResult {
  if (!text.trim())
    return { pages: Array.from({ length: pageCount }, (_, i) => i + 1) }

  const pages: number[] = []
  for (const raw of text.split(/[,;]/)) {
    const part = raw.trim()
    if (!part)
      continue
    const match = RANGE.exec(part.replace(/–/g, '-'))
    if (!match)
      return { error: t('"{part}" is not a page range. Use page numbers like 1-3, 5, 8-', { part }) }
    const start = Number(match[1])
    const end = match[2] === undefined ? start : match[2] === '' ? pageCount : Number(match[2])
    if (start < 1 || end < start)
      return { error: t('"{part}" is not a valid range', { part }) }
    if (end > pageCount)
      return { error: t('"{part}" is out of range: the PDF has {pageCount} {pages}', { part, pageCount, pages: pageCount === 1 ? t('page') : t('pages') }) }
    for (let page = start; page <= end; page++)
      pages.push(page)
  }
  return pages.length ? { pages } : { error: t('Enter the pages to use, e.g. 1-3, 5') }
}
