import { sitePages, tools } from '~/lib/tools'

// Every public page, for search engines. New tools in lib/tools.ts appear automatically.
export default defineEventHandler((event) => {
  const base = useRuntimeConfig(event).public.siteUrl.replace(/\/$/, '')
  const urls = ['/', ...tools.map(tool => tool.to), ...sitePages.map(page => page.to)]
    .map(path => `  <url><loc>${base}${path}</loc></url>`)
    .join('\n')
  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
})
