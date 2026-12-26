<script setup lang="ts">
import { localePath, t } from '@/lib/i18n'
import { SITE_EMAIL, SITE_NAME, tools } from '@/lib/tools'

useInfoPageSeo(
  '/privacy',
  t('Privacy Policy'),
  t('How Filekit handles your files and data: browser tools never upload your files, and files sent to our servers are deleted after processing.'),
  'WebPage',
)

// Update when this policy changes
const LAST_UPDATED = t('26 December 2026')

const browserTools = tools.filter(tool => tool.runs === 'browser')
const serverTools = tools.filter(tool => tool.runs === 'server')
</script>

<template>
  <article class="mx-auto max-w-3xl space-y-8">
    <header class="space-y-2">
      <h1 class="text-3xl font-bold tracking-tight">{{ t('Privacy Policy') }}</h1>
      <p class="text-muted-foreground text-sm">{{ t('Last updated: {lastUpdated}', { lastUpdated: LAST_UPDATED }) }}</p>
    </header>

    <ProseContent>
      <p>
        {{ t('{siteName} (“we”, “us”) runs the website filekit.tools. This policy explains what happens to the files you process and to the little information we collect about visits. In short:', { siteName: SITE_NAME }) }}
      </p>
      <ul>
        <li><strong>{{ t('We don\'t keep your files.') }}</strong> {{ t('They are deleted after processing, and we don\'t read, share or sell them.') }}</li>
        <li><strong>{{ t('Many tools never upload your files at all:') }}</strong> {{ t('they work entirely in your browser.') }}</li>
        <li><strong>{{ t('No accounts, no cookies, no tracking across websites.') }}</strong></li>
      </ul>

      <h2>{{ t('Your files') }}</h2>
      <h3>{{ t('Tools that run in your browser') }}</h3>
      <p>{{ t('These tools process your files on your own device. Your files are never sent to us or anyone else:') }}</p>
      <ul>
        <li v-for="tool in browserTools" :key="tool.to">
          <NuxtLink :to="localePath(tool.to)">{{ t(tool.title) }}</NuxtLink>
        </li>
      </ul>
      <p>
        <NuxtLink :to="localePath('/open')">{{ t('Open Any File') }}</NuxtLink>
        {{ t('works in your browser too: it reads the first bytes of your file on your device to tell what kind of file it is, and the file is never uploaded. If you then choose a tool to convert it, that tool handles it as described on this page.') }}
      </p>

      <h3>{{ t('Tools that use our servers') }}</h3>
      <p>{{ t('These tools need more computing power, so your file is sent to our servers to be processed:') }}</p>
      <ul>
        <li v-for="tool in serverTools" :key="tool.to">
          <NuxtLink :to="localePath(tool.to)">{{ t(tool.title) }}</NuxtLink>
        </li>
      </ul>
      <p>{{ t('For these tools:') }}</p>
      <ul>
        <li>{{ t('Your file is sent over an encrypted (HTTPS) connection.') }}</li>
        <li>{{ t('It is processed on servers run by Amazon Web Services (AWS) in Singapore, in memory or in a temporary folder that is deleted right after.') }}</li>
        <li>
          {{ t('The result is sent straight back to your browser. For files and results up to 4 MB, nothing is stored: they are discarded as soon as the request is finished, usually within seconds.') }}
        </li>
        <li>
          {{ t('Files over 4 MB, and results over 4 MB, are too big to send in one request. They pass through private, temporary storage (Amazon S3, also in Singapore) instead. An uploaded file is deleted as soon as it has been read for processing. A result is stored so your browser can download it, through a private link that stops working after 15 minutes. Results, and any upload that was never processed, are then deleted automatically, normally within two days.') }}
        </li>
        <li>
          {{ t('The passport photo tools send only a reduced copy of your photo. They find where your face is (the position of your eyes, nose, mouth and chin) and the outline of your head, only to size and place the photo. They don\'t recognize or identify anyone: no face template or other biometric data is created or kept, and the copy is deleted as soon as it has been measured.') }}
        </li>
        <li>
          {{ t('No person looks at your files, and they are not used for any other purpose, such as training AI models or advertising.') }}
        </li>
      </ul>
      <p>
        {{ t('Please don\'t process files you are not allowed to share with a service like ours, for example documents covered by a confidentiality agreement.') }}
      </p>

      <h2>{{ t('Information collected automatically') }}</h2>
      <h3>{{ t('Analytics') }}</h3>
      <p>
        {{ t('We use') }} <a href="https://www.cloudflare.com/web-analytics/" target="_blank" rel="noopener">{{ t('Cloudflare Web Analytics') }}</a>
        {{ t('to understand which pages and tools are used, so we can improve them. It does not use cookies, does not fingerprint your device and does not follow you across other websites. We only see totals, such as the pages visited, the referring website, the country, the type of browser and device, and how fast pages load. We cannot identify you from it.') }}
      </p>
      <h3>{{ t('Technical logs') }}</h3>
      <p>
        {{ t('Like every website, our hosting providers receive your IP address and basic request details (such as the page or tool requested and the time) in order to deliver the site and protect it from abuse and attacks. Error reports from our servers contain technical details about the failure, not the contents of your files. These logs are kept only as long as needed for security and to keep the service working.') }}
      </p>
      <h3>{{ t('Usage limits') }}</h3>
      <p>
        {{ t('To keep the service fast and free for everyone, the tools that use our servers limit how many requests one visitor can make per minute and per hour. To count them, we store a one-way hash of your IP address (not the address itself) with a request count. These counts expire after an hour and are then deleted automatically.') }}
      </p>

      <h2>{{ t('Cookies') }}</h2>
      <p>
        {{ t('{siteName} does not use cookies and does not store anything on your device, other than what your browser caches to load pages faster. If this ever changes, for example if we show advertising, we will update this policy and ask for your consent where the law requires it.', { siteName: SITE_NAME }) }}
      </p>

      <h2>{{ t('Service providers') }}</h2>
      <p>{{ t('We use these companies to run {siteName}. They process data only on our behalf:', { siteName: SITE_NAME }) }}</p>
      <ul>
        <li>
          <strong>{{ t('Cloudflare') }}</strong>{{ t(': website hosting, security and analytics (') }}<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">{{ t('privacy policy') }}</a>).
        </li>
        <li>
          <strong>{{ t('Amazon Web Services') }}</strong>{{ t(': processing files for the tools that use our servers (') }}<a href="https://aws.amazon.com/privacy/" target="_blank" rel="noopener">{{ t('privacy policy') }}</a>).
        </li>
      </ul>
      <p>{{ t('We do not sell or rent your information to anyone.') }}</p>

      <h2>{{ t('Your rights') }}</h2>
      <p>
        {{ t('Because we don\'t keep your files or create accounts, we hold almost no information about you. Depending on where you live (for example under the GDPR in the European Union and the United Kingdom, or the CCPA in California), you may have the right to ask what personal data we hold about you, to have it corrected or deleted, and to object to how it is used. To make a request, or if you have any question about your privacy, contact us at') }}
        <a :href="`mailto:${SITE_EMAIL}`">{{ SITE_EMAIL }}</a>{{ t('. You can also complain to your local data protection authority.') }}
      </p>

      <h2>{{ t('Children') }}</h2>
      <p>
        {{ t('{siteName} is a general-purpose tool and is not directed at children under 13. We do not knowingly collect personal information from children.', { siteName: SITE_NAME }) }}
      </p>

      <h2>{{ t('Changes to this policy') }}</h2>
      <p>
        {{ t('If we change how we handle data, we will update this page and the date at the top. Significant changes will be noted on the site.') }}
      </p>

      <p>
        {{ t('The rules for using the tools are in our') }} <NuxtLink :to="localePath('/terms')">{{ t('Terms of Use') }}</NuxtLink>.
      </p>

      <h2>{{ t('Contact') }}</h2>
      <p>
        {{ t('Questions about this policy? Email') }} <a :href="`mailto:${SITE_EMAIL}`">{{ SITE_EMAIL }}</a> {{ t('or see our') }}
        <NuxtLink :to="localePath('/contact')">{{ t('contact page') }}</NuxtLink>.
      </p>
    </ProseContent>
  </article>
</template>
