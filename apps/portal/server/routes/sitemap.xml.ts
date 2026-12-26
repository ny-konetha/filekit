import { localePath, LOCALES } from '~/lib/i18n'
import { openPaths } from '~/lib/openPages'
import { guides, sitePages, tools } from '~/lib/tools'

// Every public page in every language, for search engines, each with its
// translations. New tools and guides in lib/tools.ts appear automatically.
export default defineEventHandler((event) => {
  const base = useRuntimeConfig(event).public.siteUrl.replace(/\/$/, '')
  const paths = ['/', ...tools.map(tool => tool.to), ...guides.map(guide => guide.to), ...openPaths, ...sitePages.map(page => page.to)]
  const urls = LOCALES.flatMap(({ code }) => paths.map((path) => {
    const links = [
      ...LOCALES.map(l => [l.tag, localePath(path, l.code)]),
      ['x-default', path],
    ].map(([tag, href]) => `    <xhtml:link rel="alternate" hreflang="${tag}" href="${base}${href}"/>`)
    return `  <url>\n    <loc>${base}${localePath(path, code)}</loc>\n${links.join('\n')}\n  </url>`
  })).join('\n')
  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`
})
