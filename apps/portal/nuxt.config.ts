import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { localePath, LOCALES } from './lib/i18n'
import { openPaths } from './lib/openPages'
import tailwindcss from '@tailwindcss/vite'

// pdf.js (PDF to Images) loads character maps, standard fonts, colour profiles
// and image decoders on demand. They're served from /pdfjs/<version>/, so they
// can be cached for good (see public/_headers).
const pdfjsDir = fileURLToPath(new URL('./node_modules/pdfjs-dist/', import.meta.url))
const pdfjsVersion: string = JSON.parse(readFileSync(`${pdfjsDir}package.json`, 'utf8')).version
const pdfjsAssets = ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map(dir => ({
  dir: `${pdfjsDir}${dir}`,
  baseURL: `/pdfjs/${pdfjsVersion}/${dir}`,
  maxAge: 60 * 60 * 24 * 365,
}))

export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  devtools: { enabled: true },
  css: ['~/assets/css/tailwind.css'],
  app: {
    head: {
      meta: [
        { name: 'theme-color', content: '#171717' },
        { property: 'og:site_name', content: 'Filekit' },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },
  modules: ['shadcn-nuxt'],
  hooks: {
    // Don't have every visitor fetch the other languages' text ahead of time
    'build:manifest': function (manifest) {
      for (const [source, file] of Object.entries(manifest)) {
        if (source.startsWith('locales/'))
          file.prefetch = file.preload = false
      }
    },
    // The same pages again for each other language: /es/pdf/merge
    'pages:extend': function (pages) {
      const codes = LOCALES.map(l => l.code).filter(code => code !== 'en')
      pages.push(...codes.flatMap(code => pages.map(page => ({
        ...page,
        name: `${code}-${page.name}`,
        path: localePath(page.path, code),
      }))))
    },
  },
  shadcn: {
    prefix: '',
    componentDir: './components/ui',
  },
  vite: {
    plugins: [tailwindcss()],
  },
  runtimeConfig: {
    public: {
      // Public address of the portal, for canonical URLs, the sitemap and
      // sharing previews. Override with NUXT_PUBLIC_SITE_URL (at build time:
      // the sitemap and robots.txt are pre-rendered).
      siteUrl: 'https://filekit.tools',
      // Base URLs of the API services. Override in production with
      // NUXT_PUBLIC_API_OCR_URL, NUXT_PUBLIC_API_CONVERT_URL and NUXT_PUBLIC_API_OFFICE_URL.
      apiOcrUrl: 'http://localhost:3001',
      apiConvertUrl: 'http://localhost:3000',
      apiOfficeUrl: 'http://localhost:3002',
      pdfjsVersion,
    },
  },
  nitro: {
    publicAssets: pdfjsAssets,
    prerender: {
      // The file type pages (/open/heic) come from one dynamic page: list them, in every language
      routes: ['/sitemap.xml', '/robots.txt', ...LOCALES.flatMap(l => ['/', ...openPaths].map(path => localePath(path, l.code)))],
      // Write pages as image/to-pdf.html, not image/to-pdf/index.html: static
      // hosts like Cloudflare Pages then serve /image/to-pdf without redirecting
      // to /image/to-pdf/, which matches the canonical URLs
      autoSubfolderIndex: false,
    },
  },
  devServer: {
    port: 8000,
  },
})