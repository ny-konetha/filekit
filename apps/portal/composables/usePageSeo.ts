import { findTool, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/tools'

interface PageSeo {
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
  const url = `${base}${path}`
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
    ogImageAlt: `${SITE_NAME}: ${SITE_TAGLINE}`,
    twitterTitle: shareTitle,
    twitterDescription: description,
    twitterImage: image,
  })
  useHead({
    link: [{ rel: 'canonical', href: url }],
    script: jsonLd.map(data => ({
      type: 'application/ld+json',
      innerHTML: JSON.stringify({ '@context': 'https://schema.org', ...data }),
    })),
  })
}

/** SEO for a tool page, from its entry in lib/tools.ts. */
export function useToolSeo(path: string) {
  const tool = findTool(path)
  const base = siteUrl()
  usePageSeo({
    path,
    title: tool.seoTitle,
    description: tool.seoDescription,
    jsonLd: [
      {
        '@type': 'WebApplication',
        'name': tool.title,
        'url': `${base}${path}`,
        'description': tool.seoDescription,
        'applicationCategory': 'UtilitiesApplication',
        'operatingSystem': 'Any',
        'browserRequirements': 'Requires JavaScript',
        'offers': { '@type': 'Offer', 'price': '0', 'priceCurrency': 'USD' },
        'isPartOf': { '@type': 'WebSite', 'name': SITE_NAME, 'url': `${base}/` },
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': SITE_NAME, 'item': `${base}/` },
          { '@type': 'ListItem', 'position': 2, 'name': tool.title, 'item': `${base}${path}` },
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
    title: `${SITE_NAME}: ${SITE_TAGLINE}`,
    fullTitle: true,
    description: SITE_DESCRIPTION,
    jsonLd: [
      { '@type': 'WebSite', 'name': SITE_NAME, 'url': `${base}/`, 'description': SITE_DESCRIPTION },
      { '@type': 'Organization', 'name': SITE_NAME, 'url': `${base}/`, 'logo': `${base}/icon-512.png` },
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
        'url': `${base}${path}`,
        'description': description,
        'isPartOf': { '@type': 'WebSite', 'name': SITE_NAME, 'url': `${base}/` },
      },
      {
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': SITE_NAME, 'item': `${base}/` },
          { '@type': 'ListItem', 'position': 2, 'name': title, 'item': `${base}${path}` },
        ],
      },
    ],
  })
}
