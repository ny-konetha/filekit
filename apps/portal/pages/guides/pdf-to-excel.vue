<script setup lang="ts">
import { ArrowRight, FileSpreadsheet } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { locale, localePath, t } from '@/lib/i18n'
import { findGuide, findTool } from '@/lib/tools'

// Written for people in the US, Canada and Australia searching "convert pdf
// to excel / spreadsheet, free, online" (Search Console, December 2026). Keep
// the steps true to the tool (limits, options) when it changes, and update
// `updated` in lib/tools.ts.

const PATH = '/guides/pdf-to-excel'
useGuideSeo(PATH)
const guide = findGuide(PATH)
const bankGuide = findGuide('/guides/bank-statement-to-excel')

const TOOL = '/pdf/to-excel'
const name = (to: string) => t(findTool(to).title)
const updated = new Date(`${guide.updated}T12:00:00Z`)
</script>

<template>
  <article class="mx-auto max-w-3xl space-y-8">
    <header class="space-y-3">
      <p class="text-muted-foreground text-sm">{{ t('Guide') }}</p>
      <h1 class="text-3xl font-bold tracking-tight">{{ t(guide.title) }}</h1>
      <p class="text-muted-foreground text-sm">
        {{ t('Updated {date}', { date: updated.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) }) }}
      </p>
    </header>

    <ProseContent>
      <p class="text-lg">
        {{ t('A PDF is made for reading, not for working with numbers. Copy a table out of one and the columns often end up in a single cell, or the numbers arrive as text that won\'t add up. Here are the ways to get a PDF table into an Excel spreadsheet, which one suits your file, and how to check and tidy the result.') }}
      </p>

      <div class="bg-muted/50 rounded-lg border p-5">
        <h2 class="!pt-0">{{ t('In short') }}</h2>
        <ol>
          <li>{{ t('Check whether your PDF is digital or scanned: both work, but scans need a closer look afterwards.') }}</li>
          <li>{{ t('Remove the password and any pages you don\'t need.') }}</li>
          <li>
            {{ t('Convert it with') }} <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink>{{ t(', free and without signing up.') }}
          </li>
          <li>{{ t('Open the XLSX file in Excel or Google Sheets and check the totals.') }}</li>
        </ol>
      </div>

      <h2>{{ t('Three ways to get a PDF into Excel') }}</h2>
      <p>{{ t('Which one is best depends on the PDF and on the software you have:') }}</p>
      <ul>
        <li>
          <strong>{{ t('Copy and paste.') }}</strong>
          {{ t('Fine for a small, simple table in a digital PDF. Select the table, copy it and paste it into Excel. If everything lands in one column, select it and use Data › Text to Columns to split it. With more than a few rows, this gets slow and error-prone.') }}
        </li>
        <li>
          <strong>{{ t('Excel\'s own PDF import.') }}</strong>
          {{ t('Excel in Microsoft 365 for Windows can read tables from a PDF: choose Data › Get Data › From File › From PDF, pick the table and click Load. It works only with digital PDFs, not scans, and isn\'t available in Excel for Mac or on the web.') }}
        </li>
        <li>
          <strong>{{ t('An online converter.') }}</strong>
          {{ t('Works on any computer or phone, reads scanned PDFs too, and gives you an XLSX file that also opens in Google Sheets, Numbers and LibreOffice. The rest of this guide uses') }}
          <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink>{{ t(', which is free and needs no account.') }}
        </li>
      </ul>

      <h2>{{ t('1. Check what kind of PDF you have') }}</h2>
      <p>
        {{ t('Open the PDF and try to select a word with your mouse. If you can, it\'s a digital PDF, made by a program such as Word or accounting software: its characters are sharp and convert most accurately. If you can\'t select anything, it\'s a scan or a photo of paper, and the text has to be recognized from the image (OCR).') }}
      </p>
      <p>
        {{ t('Both kinds work. With scans, the better the scan, the better the result: straight pages, scanned at 300 dpi or more, with no shadows. Check the figures of a scanned table more carefully afterwards.') }}
      </p>

      <h2>{{ t('2. Prepare the PDF') }}</h2>
      <ul>
        <li>
          <strong>{{ t('Password-protected?') }}</strong>
          {{ t('If the PDF asks for a password when you open it, remove it first with') }}
          <NuxtLink :to="localePath('/pdf/unlock')">{{ name('/pdf/unlock') }}</NuxtLink>{{ t(': you enter the password once, and the unlocked copy opens without it.') }}
        </li>
        <li>
          <strong>{{ t('Longer than 10 pages?') }}</strong>
          {{ t('You can convert up to 10 pages at a time. Keep only the pages with tables using') }}
          <NuxtLink :to="localePath('/pdf/delete-pages')">{{ name('/pdf/delete-pages') }}</NuxtLink>{{ t(', or split the PDF with') }}
          <NuxtLink :to="localePath('/pdf/split')">{{ name('/pdf/split') }}</NuxtLink> {{ t('and convert the parts.') }}
        </li>
        <li>
          <strong>{{ t('Several PDFs?') }}</strong>
          {{ t('Add them together, up to 10 PDFs with 10 pages in total, and they all go into one workbook.') }}
        </li>
      </ul>

      <h2>{{ t('3. Convert it to Excel') }}</h2>
      <ol>
        <li>
          {{ t('Open') }} <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink> {{ t('and add your PDF, or several, by dragging them onto the page or choosing them from your device.') }}
        </li>
        <li>{{ t('Choose how the pages are arranged. "One sheet for each page" puts each page on a sheet of its own. "All pages on one sheet" joins them into one long table: use it when a table continues over several pages. Headings and page headers that repeat on every page are then kept only once.') }}</li>
        <li>{{ t('Press "Convert to Excel" and download the XLSX file. It opens in Excel, Google Sheets, Numbers and LibreOffice.') }}</li>
      </ol>
      <p>
        {{ t('Rows and columns are kept, bold text and cell colors are copied, and numbers become real numbers, including percentages and amounts with thousands separators, so formulas work on them straight away.') }}
      </p>

      <h2>{{ t('4. Check and tidy the result') }}</h2>
      <p>{{ t('Any tool that reads a document can make mistakes, especially with scans, so check the figures that matter before you rely on them:') }}</p>
      <ul>
        <li>
          <strong>{{ t('Compare the totals.') }}</strong>
          {{ t('If the PDF prints a total, add up the same column in Excel and compare. With the amounts in column D, in rows 2 to 20, that\'s') }}
          <code>{{ t('=SUM(D2:D20)') }}</code>{{ t('. If the two match, every amount in the column is right.') }}
        </li>
        <li>
          <strong>{{ t('Look at unusual cells.') }}</strong>
          {{ t('Cells that span several columns, or hold several lines of text, may need some tidying: join or split them by hand.') }}
        </li>
        <li>
          <strong>{{ t('Turn dates into real dates.') }}</strong>
          {{ t('Dates are kept as text, exactly as in the PDF, because 03/04/2026 means March 4 in the US and 3 April in Australia. To sort by date in Excel, select the column, choose Data › Text to Columns, and pick Date and the order your PDF uses in the last step.') }}
        </li>
      </ul>

      <h2>{{ t('5. Open it in Google Sheets') }}</h2>
      <p>
        {{ t('In Google Sheets, choose File › Import › Upload and pick the XLSX file, or upload the file to Google Drive and open it from there with Google Sheets. Rows, columns, numbers and formatting come across as they are.') }}
      </p>

      <h2>{{ t('Common problems') }}</h2>
      <ul>
        <li>
          <strong>{{ t('Some numbers or letters are wrong.') }}</strong>
          {{ t('This happens mostly with blurry, skewed or low-resolution scans. Scan the page again, straight and at 300 dpi or more, and convert it again.') }}
        </li>
        <li>
          <strong>{{ t('A table continues over several pages.') }}</strong>
          {{ t('Choose "All pages on one sheet" to get one long table, with the repeated headings kept once.') }}
        </li>
        <li>
          <strong>{{ t('Columns are shifted.') }}</strong>
          {{ t('Unusual layouts, such as cells that span several columns, can push a value into the next column. Move it back, and compare the totals again.') }}
        </li>
        <li>
          <strong>{{ t('You only have a screenshot or a photo of the table.') }}</strong>
          {{ t('Use') }} <NuxtLink :to="localePath('/image/to-excel')">{{ name('/image/to-excel') }}</NuxtLink>{{ t(': it reads tables from pictures in the same way.') }}
        </li>
        <li>
          <strong>{{ t('It\'s a bank statement.') }}</strong>
          {{ t('Read') }} <NuxtLink :to="localePath(bankGuide.to)">{{ t(bankGuide.title) }}</NuxtLink>{{ t(': it shows how to check the balances, fix the dates and sort your spending.') }}
        </li>
        <li>
          <strong>{{ t('Is it safe to upload a PDF?') }}</strong>
          {{ t('Your file is sent over an encrypted connection, used only to create your spreadsheet, and deleted afterwards. The') }}
          <NuxtLink :to="localePath('/privacy')">{{ t('Privacy Policy') }}</NuxtLink> {{ t('explains exactly how files are handled.') }}
        </li>
      </ul>
    </ProseContent>

    <div class="bg-muted/50 flex flex-col items-start gap-4 rounded-lg border p-6 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-center gap-3">
        <FileSpreadsheet class="size-6 shrink-0" />
        <p class="font-medium">{{ t('Ready? Convert your PDF now: it takes a few seconds per page.') }}</p>
      </div>
      <Button as-child>
        <NuxtLink :to="localePath(TOOL)">
          {{ name(TOOL) }}
          <ArrowRight />
        </NuxtLink>
      </Button>
    </div>

    <RelatedTools :tools="['/pdf/to-excel', '/pdf/unlock', '/image/to-excel', '/pdf/bank-statement-to-excel']" />
  </article>
</template>
