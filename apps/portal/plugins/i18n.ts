import { type Language, locale, setLanguage, splitPath } from '@/lib/i18n'
import { loadMessages } from '@/locales'

// Picks the language from the address (/es/… is Spanish) before anything is shown.
export default defineNuxtPlugin({
  name: 'i18n',
  enforce: 'pre',
  async setup(nuxtApp) {
    const path = import.meta.server ? nuxtApp.ssrContext!.url.split(/[?#]/)[0]! : window.location.pathname
    const { locale: code } = splitPath(path)
    const language: Language = { locale: code, messages: code === 'en' ? null : await loadMessages[code]() }

    if (import.meta.server) {
      // Pages are built side by side: each looks up its own language
      const app = nuxtApp as typeof nuxtApp & { _language?: Language }
      app._language = language
      setLanguage(() => {
        const building = tryUseNuxtApp() as typeof app | null
        if (!building?._language)
          throw new Error('t() was called outside a component while building a page: use msg() there instead')
        return building._language
      })
      return
    }

    setLanguage(() => language)
    // Text already on screen doesn't change by itself: load the page again for another language
    addRouteMiddleware('language', (to) => {
      if (splitPath(to.path).locale !== locale())
        return navigateTo(to.fullPath, { external: true })
    }, { global: true })
  },
})
