import { localePath, locale, LOCALES, t } from '@/lib/i18n'
import type { OpenPage } from '@/lib/openPages'
import { findGuide, findTool, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/tools'

interface PageSeo {
  /** Without a language prefix */
  path: string
  /** Page title; " · Filekit" is added unless `fullTitle` */
  title: string
  description: string
  fullTitle?: boolean
  /** schema.org structured data for search engines */
  jsonLd?: Record<string, unknown>[]
}

export function siteUrl(): string {
  return useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
}

/** Title, description, canonical URL, social sharing preview and structured data. */
export function usePageSeo({ path, title, description, fullTitle = false, jsonLd = [] }: PageSeo) {
  const base = siteUrl()
  const url = `${base}${localePath(path)}`
  const shareTitle = fullTitle ? title : `${title} · ${SITE_NAME}`
  const image = `${base}/og-image.png`

  useSeoMeta({
    title,
    titleTemplate: fullTitle ? '%s' : undefined,
    description,
    ogTitle: shareTitle,
    ogDescription: description,
    ogUrl: url,
    ogImage: image,
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: `${SITE_NAME}: ${t(SITE_TAGLINE)}`,
    twitterTitle: shareTitle,
    twitterDescription: description,
    twitterImage: image,
  })
  useHead({
    link: [
      { rel: 'canonical', href: url },
      // The same page in every language, so search engines show the right one
      ...LOCALES.map(l => ({ rel: 'alternate' as const, hreflang: l.tag, href: `${base}${localePath(path, l.code)}` })),
      { rel: 'alternate', hreflang: 'x-default', href: `${base}${path}` },
    ],
    script: jsonLd.map(data => ({
      type: 'application/ld+json',
      innerHTML: JSON.stringify({ '@context': 'https://schema.org', 'inLanguage': data['@type'] === 'WebSite' || data['@type'] === 'WebApplication' ? locale() : undefined, ...data }),
    })),
  })
}

/** SEO for a tool page, from its entry in lib/tools.ts. */
export function useToolSeo(path: string) {
  const tool = findTool(path)
  const base = siteUrl()
  usePageSeo({
    path,
    title: t(tool.seoTitle),
    description: t(tool.seoDescription),
    jsonLd: [
      {
        '@type': 'WebApplication',
        'name': t(tool.title),
        'url': `${base}${localePath(path)}`,
        'description': t(tool.seoDescription),
        'applicationCategory': 'UtilitiesApplication',
        'operatingSystem': 'Any',
        'browserRequirements': 'Requires JavaScript',
        'offers': { '@type': 'Offer', 'price': '0', 'priceCurrency': 'USD' },
        'isPartOf': { '@type': 'WebSite', 'name': SITE_NAME, 'url': `${base}${localePath('/')}` },
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': SITE_NAME, 'item': `${base}${localePath('/')}` },
          { '@type': 'ListItem', 'position': 2, 'name': t(tool.title), 'item': `${base}${localePath(path)}` },
        ],
      },
    ],
  })
}

/** SEO for a guide, from its entry in lib/tools.ts. */
export function useGuideSeo(path: string) {
  const guide = findGuide(path)
  const base = siteUrl()
  const url = `${base}${localePath(path)}`
  usePageSeo({
    path,
    title: t(guide.seoTitle),
    description: t(guide.seoDescription),
    jsonLd: [
      {
        '@type': 'Article',
        'headline': t(guide.title),
        'description': t(guide.seoDescription),
        'url': url,
        'datePublished': guide.published,
        'dateModified': guide.updated,
        'author': { '@type': 'Organization', 'name': SITE_NAME, 'url': `${base}${localePath('/')}` },
        'publisher': { '@type': 'Organization', 'name': SITE_NAME, 'logo': { '@type': 'ImageObject', 'url': `${base}/icon-512.png` } },
        'image': `${base}/og-image.png`,
        'inLanguage': locale(),
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': SITE_NAME, 'item': `${base}${localePath('/')}` },
          { '@type': 'ListItem', 'position': 2, 'name': t(guide.title), 'item': url },
        ],
      },
    ],
  })
}

/** SEO for a page about a kind of file (/open/heic), from lib/openPages.ts. */
export function useOpenPageSeo(page: OpenPage) {
  const base = siteUrl()
  const path = `/open/${page.slug}`
  const url = `${base}${localePath(path)}`
  usePageSeo({
    path,
    title: t(page.seoTitle),
    description: t(page.seoDescription),
    jsonLd: [
      {
        '@type': 'Article',
        'headline': t(page.title),
        'description': t(page.seoDescription),
        'url': url,
        'dateModified': page.updated,
        'author': { '@type': 'Organization', 'name': SITE_NAME, 'url': `${base}${localePath('/')}` },
        'publisher': { '@type': 'Organization', 'name': SITE_NAME, 'logo': { '@type': 'ImageObject', 'url': `${base}/icon-512.png` } },
        'image': `${base}/og-image.png`,
        'inLanguage': locale(),
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': SITE_NAME, 'item': `${base}${localePath('/')}` },
          { '@type': 'ListItem', 'position': 2, 'name': t('Open Any File'), 'item': `${base}${localePath('/open')}` },
          { '@type': 'ListItem', 'position': 3, 'name': t(page.title), 'item': url },
        ],
      },
    ],
  })
}

/** SEO for the home page. */
export function useHomeSeo() {
  const base = siteUrl()
  usePageSeo({
    path: '/',
    title: `${SITE_NAME}: ${t(SITE_TAGLINE)}`,
    fullTitle: true,
    description: t(SITE_DESCRIPTION),
    jsonLd: [
      { '@type': 'WebSite', 'name': SITE_NAME, 'url': `${base}${localePath('/')}`, 'description': t(SITE_DESCRIPTION) },
      { '@type': 'Organization', 'name': SITE_NAME, 'url': `${base}${localePath('/')}`, 'logo': `${base}/icon-512.png` },
    ],
  })
}

/** SEO for a page about the site (About, Contact, Privacy Policy). */
export function useInfoPageSeo(path: string, title: string, description: string, type: 'AboutPage' | 'ContactPage' | 'WebPage') {
  const base = siteUrl()
  usePageSeo({
    path,
    title,
    description,
    jsonLd: [
      {
        '@type': type,
        'name': title,
        'url': `${base}${localePath(path)}`,
        'description': description,
        'isPartOf': { '@type': 'WebSite', 'name': SITE_NAME, 'url': `${base}${localePath('/')}` },
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': SITE_NAME, 'item': `${base}${localePath('/')}` },
          { '@type': 'ListItem', 'position': 2, 'name': title, 'item': `${base}${localePath(path)}` },
        ],
      },
    ],
  })
}
