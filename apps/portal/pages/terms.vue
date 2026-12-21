<script setup lang="ts">
import { localePath, t } from '@/lib/i18n'
import { SITE_EMAIL, SITE_NAME } from '@/lib/tools'

// Written without a lawyer: the sections on warranties and liability (marked
// "LEGAL REVIEW" below) are the ones a lawyer should check before relying on them.

useInfoPageSeo(
  '/terms',
  t('Terms of Use'),
  t('The rules for using Filekit\'s free online tools: what you may upload, how results are provided, and the limits of our responsibility.'),
  'WebPage',
)

// Update when these terms change
const LAST_UPDATED = t('21 December 2026')
</script>

<template>
  <article class="mx-auto max-w-3xl space-y-8">
    <header class="space-y-2">
      <h1 class="text-3xl font-bold tracking-tight">{{ t('Terms of Use') }}</h1>
      <p class="text-muted-foreground text-sm">{{ t('Last updated: {lastUpdated}', { lastUpdated: LAST_UPDATED }) }}</p>
    </header>

    <ProseContent>
      <p>
        {{ t('These terms apply when you use the website filekit.tools and its tools (“{siteName}”, “the service”). {siteName} is run by an independent developer (“we”, “us”). By using the service, you agree to these terms. If you don\'t agree, please don\'t use it.', { siteName: SITE_NAME }) }}
      </p>

      <h2>{{ t('The service') }}</h2>
      <p>
        {{ t('{siteName} offers free online tools for PDF, Office files and images. Some tools work in your browser; others send your file to our servers, as described in the', { siteName: SITE_NAME }) }}
        <NuxtLink :to="localePath('/privacy')">{{ t('Privacy Policy') }}</NuxtLink>{{ t('. To keep the service fast and free, the tools that use our servers have limits on file size, number of pages and how many files one visitor can process in a given time.') }}
      </p>

      <h2>{{ t('Your files') }}</h2>
      <ul>
        <li>{{ t('Only process files that you own or have permission to use. This includes removing a password from a PDF: only do it if you are entitled to open the file.') }}</li>
        <li>{{ t('Your files remain yours. We claim no rights to them, and we use them only to produce the result you asked for.') }}</li>
        <li>{{ t('Don\'t process files that you are not allowed to share with a service like ours, for example documents covered by a confidentiality agreement.') }}</li>
      </ul>

      <h2>{{ t('Acceptable use') }}</h2>
      <p>{{ t('Please don\'t use {siteName} to:', { siteName: SITE_NAME }) }}</p>
      <ul>
        <li>{{ t('process content that is illegal, or that infringes someone else\'s copyright, privacy or other rights;') }}</li>
        <li>{{ t('upload malware or files designed to harm our systems or other people;') }}</li>
        <li>{{ t('get around the usage limits, overload the service, or attack or probe it;') }}</li>
        <li>{{ t('call our servers from your own programs or scripts, or resell the service, without our written permission.') }}</li>
      </ul>
      <p>{{ t('We may block access for anyone who breaks these rules.') }}</p>

      <h2>{{ t('Results') }}</h2>
      <p>
        {{ t('Our tools work automatically. Results can contain mistakes: text recognition (OCR) can misread characters, conversions between formats may not look exactly like the original, and compression lowers the quality of images. Always check a result before you rely on it, especially for important figures and documents, and keep your original files.') }}
      </p>

      <!-- LEGAL REVIEW: the next two sections -->
      <h2>{{ t('No warranty') }}</h2>
      <p>
        {{ t('The service is free and is provided “as is” and “as available”. As far as the law allows, we make no promises that it will always be available, free of errors, or suitable for a particular purpose.') }}
      </p>

      <h2>{{ t('Limitation of liability') }}</h2>
      <p>
        {{ t('As far as the law allows, we are not liable for any loss or damage that comes from using or being unable to use {siteName}, including lost data, lost profits, or mistakes in results. Nothing in these terms limits any rights you have by law that cannot be limited.', { siteName: SITE_NAME }) }}
      </p>

      <h2>{{ t('Changes') }}</h2>
      <p>
        {{ t('We may change, add or remove tools, or change or stop the service, at any time. We may also update these terms: the date at the top shows when they last changed. If you keep using the service after a change, the new terms apply.') }}
      </p>

      <h2>{{ t('Contact') }}</h2>
      <p>
        {{ t('Questions about these terms? Email') }} <a :href="`mailto:${SITE_EMAIL}`">{{ SITE_EMAIL }}</a> {{ t('or see our') }}
        <NuxtLink :to="localePath('/contact')">{{ t('contact page') }}</NuxtLink>.
      </p>
    </ProseContent>
  </article>
</template>
