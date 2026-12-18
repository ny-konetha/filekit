// Finds the text in the source that is marked for translation.

import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const FOLDERS = ['components', 'composables', 'layouts', 'lib', 'pages', 'plugins']

/** Every source file of the portal (components/ui, the shared kit, has no text). */
export function sourceFiles(): { name: string, code: string }[] {
  return FOLDERS
    .flatMap(folder => readdirSync(`${ROOT}${folder}`, { recursive: true, encoding: 'utf8' }).map(file => `${folder}/${file.replaceAll('\\', '/')}`))
    .filter(name => /\.(?:vue|ts)$/.test(name) && !name.startsWith('components/ui/') && name !== 'lib/i18n.ts')
    .map(name => ({ name, code: readFileSync(`${ROOT}${name}`, 'utf8') }))
}

/** The texts in t('…') and msg('…'), each with the files using it. */
export function markedTexts(): Map<string, string[]> {
  const texts = new Map<string, string[]>()
  for (const { name, code } of sourceFiles()) {
    for (const [, quoted] of code.matchAll(/(?<![\w.$])(?:t|msg)\(\s*'((?:\\.|[^'\\])*)'/g)) {
      const text = quoted!.replace(/\\(.)/g, '$1')
      texts.set(text, [...texts.get(text) ?? [], name])
    }
  }
  return texts
}
