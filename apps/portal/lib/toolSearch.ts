// Finds tools by what people call them: "shrink" finds Compress PDF. Runs in the
// browser, so nothing typed is sent anywhere.

import { msg, t } from '@/lib/i18n'
import { type Tool, tools } from '@/lib/tools'

/** Open Any File (/open) isn't a tool, but people look for it the same way */
export const OPEN_ANY_FILE: Tool = {
  to: '/open',
  group: 'Office',
  runs: 'browser',
  title: msg('Open Any File'),
  description: msg('Can\'t open a file? Find out what it really is and how to open it.'),
  keywords: msg('what is this file, open file, unknown file, file type, identify file, no extension, file extension, can\'t open, dat file, winmail.dat, heic, webp, avif, pages, numbers, keynote, odt, rtf, raw'),
  seoTitle: '',
  seoDescription: '',
}

// Words that don't tell tools apart: English and Spanish (without accents)
const FILLER = new Set(('a an and the my your to into from in on of for with how can i do make file files online free tool'
  + ' un una el la los las mi mis tu de del en al por para con como y o puedo hacer archivo archivos gratis herramienta').split(' '))

const TITLE = 6
const KEYWORD = 4
const DESCRIPTION = 1
const PHRASE = 20

interface Entry {
  tool: Tool
  /** Title and keywords, each as words: "docx to pdf" → ['docx', 'to', 'pdf'] */
  phrases: { words: string[], weight: number }[]
  description: string[]
}

/** Lower case, without accents, split into words. */
function wordsOf(text: string): string[] {
  return text.normalize('NFD').replace(/[\u0300-\u036F]/g, '').normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
}

function entryFor(tool: Tool): Entry {
  // In English too: many people type "merge" on the Spanish pages
  const both = (text: string) => [...new Set([text, t(text)])]
  return {
    tool,
    phrases: [
      ...both(tool.title).map(text => ({ words: wordsOf(text), weight: TITLE })),
      ...both(tool.keywords).flatMap(text => text.split(',').map((phrase, i) => ({
        words: wordsOf(phrase),
        weight: KEYWORD - i / 20, // the most used ones come first
      }))),
    ],
    description: both(tool.description).flatMap(wordsOf),
  }
}

/** Whether two words differ by one typed, missing, wrong or swapped letter at most. */
function isTypo(typed: string, word: string): boolean {
  if (Math.abs(typed.length - word.length) > 1)
    return false
  let start = 0
  while (start < typed.length && typed[start] === word[start])
    start++
  let end = 0
  while (end < Math.min(typed.length, word.length) - start && typed.at(-1 - end) === word.at(-1 - end))
    end++
  const a = typed.slice(start, typed.length - end)
  const b = word.slice(start, word.length - end)
  return (a.length <= 1 && b.length <= 1) || (a.length === 2 && a === [...b].reverse().join(''))
}

/** How well the words match a tool; 0 when one of them isn't in it at all. */
function score(entry: Entry, words: string[], allowTypos: boolean): number {
  const matches = (typed: string, word: string) =>
    word.startsWith(typed) || (allowTypos && typed.length >= 4 && (isTypo(typed, word) || isTypo(typed, word.slice(0, typed.length))))

  let total = 0
  for (const typed of words) {
    const best = Math.max(
      0,
      ...entry.phrases.flatMap(phrase => phrase.words.filter(word => matches(typed, word)).map(word => phrase.weight + (word === typed ? 1 : 0))),
      ...entry.description.filter(word => matches(typed, word)).map(() => DESCRIPTION),
    )
    if (!best)
      return 0
    total += best
  }
  // "pdf to word" and "word to pdf" have the same words: the order decides
  const inOrder = entry.phrases.filter(({ words: phrase }) => {
    let at = -1
    return words.every((typed) => {
      at = phrase.findIndex((word, i) => i > at && matches(typed, word))
      return at >= 0
    })
  })
  return total + Math.max(0, ...inOrder.map(phrase => PHRASE + phrase.weight))
}

/** The tools that match, best first. With nothing typed, none. */
export function searchTools(query: string): Tool[] {
  const typed = wordsOf(query)
  const telling = typed.filter(word => !FILLER.has(word))
  const words = telling.length ? telling : typed
  if (!words.length)
    return []

  const entries = [...tools, OPEN_ANY_FILE].map(entryFor)
  for (const allowTypos of [false, true]) {
    const found = entries
      .map(entry => ({ tool: entry.tool, score: score(entry, words, allowTypos) }))
      .filter(result => result.score > 0)
    if (found.length)
      return found.sort((a, b) => b.score - a.score).map(result => result.tool)
  }
  return []
}
