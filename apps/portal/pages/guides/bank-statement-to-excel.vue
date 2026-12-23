<script setup lang="ts">
import { ArrowRight, Landmark } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { locale, localePath, t } from '@/lib/i18n'
import { findGuide, findTool } from '@/lib/tools'

// Written for people in the US, Canada and Australia who want their statement
// in a spreadsheet: budgeting, bookkeeping, taxes. Keep the steps true to the
// tool (limits, options) when it changes, and update `updated` in lib/tools.ts.

const PATH = '/guides/bank-statement-to-excel'
useGuideSeo(PATH)
const guide = findGuide(PATH)

const TOOL = '/pdf/bank-statement-to-excel'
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
        {{ t('Your bank statement has everything you need for a budget, your bookkeeping or your tax return. But as a PDF, you can\'t sort it, filter it or add it up, and copying from it usually jumbles the columns. Here is how to get your transactions into a proper spreadsheet in a few minutes, check that nothing went wrong, and start working with the numbers.') }}
      </p>

      <div class="bg-muted/50 rounded-lg border p-5">
        <h2 class="!pt-0">{{ t('In short') }}</h2>
        <ol>
          <li>{{ t('Download the statement from your online banking as a PDF.') }}</li>
          <li>{{ t('Remove the password, if it has one.') }}</li>
          <li>
            {{ t('Convert it with') }} <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink>{{ t(', free and without signing up.') }}
          </li>
          <li>{{ t('Check that the balances add up, then turn the dates into real dates.') }}</li>
        </ol>
      </div>

      <h2>{{ t('Before you start: can you get a CSV file instead?') }}</h2>
      <p>
        {{ t('Many banks let you export your transactions directly as a CSV or Excel file, often under a name like "Download transactions" or "Export". If yours does, and it covers the dates you need, use that: the file is exact and needs no conversion. Banks usually offer it only for recent months, though, and accountants, lenders and landlords often work with the PDF statement itself. For those, convert the PDF.') }}
      </p>

      <h2>{{ t('1. Download your statement as a PDF') }}</h2>
      <p>
        {{ t('Sign in to your online banking on a computer and look for a section called Statements, Documents or eStatements. Choose the account and the month, and save the statement as a PDF.') }}
      </p>
      <p>
        {{ t('Downloaded statements give the best results, because every character is sharp. Scanned or photographed paper statements work too, but check their figures more carefully afterwards. Converting several months? Download each one: you can convert up to 10 statements together, with 10 pages in total.') }}
      </p>

      <h2>{{ t('2. Remove the password, if there is one') }}</h2>
      <p>
        {{ t('Statements downloaded from online banking usually open straight away. Statements sent by email are sometimes protected with a password, and the email says what it is. If your PDF asks for a password when you open it, remove it first with') }}
        <NuxtLink :to="localePath('/pdf/unlock')">{{ name('/pdf/unlock') }}</NuxtLink>{{ t(': you enter the password once, and the unlocked copy opens without it.') }}
      </p>

      <h2>{{ t('3. Convert it to Excel') }}</h2>
      <ol>
        <li>
          {{ t('Open') }} <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink> {{ t('and add your PDF. For several months, add them all, oldest first.') }}
        </li>
        <li>{{ t('Leave "All pages on one sheet" chosen to get one list of transactions. The account details and column headings that repeat on every page are kept only once.') }}</li>
        <li>{{ t('Press "Convert to Excel" and download the XLSX file. It opens in Excel, Google Sheets, Numbers and LibreOffice.') }}</li>
      </ol>
      <p>
        {{ t('Dates, descriptions, debits, credits and balances go into their own columns. Amounts become real numbers, including ones written as (45.00), 45.00- or with CR and DR, so you can add them up straight away.') }}
      </p>

      <h2>{{ t('4. Check that it adds up') }}</h2>
      <p>
        {{ t('Any tool that reads a document can make mistakes, especially with scans, so check the totals before you rely on them. The quickest check uses the balances printed on your statement:') }}
      </p>
      <p><strong>{{ t('Opening balance + total credits − total debits = closing balance') }}</strong></p>
      <p>
        {{ t('Below the last transaction, add up each amount column. If the debits are in column C and the credits in column D, in rows 2 to 40, that\'s') }}
        <code>{{ t('=SUM(C2:C40)') }}</code> {{ t('and') }} <code>{{ t('=SUM(D2:D40)') }}</code>{{ t('. If the result matches the closing balance, every amount is right. If it doesn\'t, the difference tells you what to look for: a missing transaction, or an amount that was read wrong.') }}
      </p>
      <p>
        {{ t('Some statements have a single amount column, with payments as negative numbers. Then the opening balance plus the sum of that column should equal the closing balance.') }}
      </p>

      <h2>{{ t('5. Turn the dates into real dates') }}</h2>
      <p>
        {{ t('Dates are kept as text, exactly as on your statement, because 03/04/2026 means March 4 on a US statement and 3 April on an Australian one. To sort or filter by date, turn them into real dates:') }}
      </p>
      <ul>
        <li>
          <strong>{{ t('In Excel:') }}</strong>
          {{ t('select the date column and choose Data › Text to Columns. Click Next twice, choose Date and the order your bank uses (MDY for most US statements, DMY for Australian ones; Canadian banks use both, so check a date you recognize), and click Finish.') }}
        </li>
        <li>
          <strong>{{ t('In Google Sheets:') }}</strong>
          {{ t('set File › Settings › Locale to your country, then in an empty column enter') }}
          <code>{{ t('=DATEVALUE(A2)') }}</code> {{ t('and choose Format › Number › Date.') }}
        </li>
      </ul>

      <h2>{{ t('6. See where your money goes') }}</h2>
      <p>{{ t('With your transactions in a spreadsheet, a few minutes of sorting shows what you spend on what:') }}</p>
      <ul>
        <li>{{ t('Add a Category column and fill it in: Groceries, Rent, Transport and so on. Sort by description first, so that repeat payments are next to each other.') }}</li>
        <li>
          {{ t('Total one category with SUMIF. With the categories in column F and the debits in column C:') }}
          <code>{{ t('=SUMIF(F2:F40,"Groceries",C2:C40)') }}</code>
        </li>
        <li>{{ t('For an overview of every category, select the table, choose Insert › PivotTable, and put Category in Rows and the debit column in Values.') }}</li>
      </ul>

      <h2>{{ t('Common problems') }}</h2>
      <ul>
        <li>
          <strong>{{ t('The PDF has more than 10 pages.') }}</strong>
          {{ t('Remove the pages without transactions, such as terms and ads, with') }}
          <NuxtLink :to="localePath('/pdf/delete-pages')">{{ name('/pdf/delete-pages') }}</NuxtLink>{{ t(', or split the statement with') }}
          <NuxtLink :to="localePath('/pdf/split')">{{ name('/pdf/split') }}</NuxtLink> {{ t('and convert the parts.') }}
        </li>
        <li>
          <strong>{{ t('An amount is in the wrong column.') }}</strong>
          {{ t('Unusual layouts sometimes move a value into the next column. The balance check above finds these quickly; move the value back and the totals match.') }}
        </li>
        <li>
          <strong>{{ t('You only have a photo of the statement.') }}</strong>
          {{ t('Use') }} <NuxtLink :to="localePath('/image/to-excel')">{{ name('/image/to-excel') }}</NuxtLink>{{ t(', with the photo taken straight on and the whole page in the picture.') }}
        </li>
        <li>
          <strong>{{ t('Is it safe to upload a bank statement?') }}</strong>
          {{ t('Your statement is sent over an encrypted connection, used only to create your spreadsheet, and deleted afterwards. The') }}
          <NuxtLink :to="localePath('/privacy')">{{ t('Privacy Policy') }}</NuxtLink> {{ t('explains exactly how files are handled.') }}
        </li>
      </ul>
    </ProseContent>

    <div class="bg-muted/50 flex flex-col items-start gap-4 rounded-lg border p-6 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-center gap-3">
        <Landmark class="size-6 shrink-0" />
        <p class="font-medium">{{ t('Ready? Convert your statement now: it takes a few seconds per page.') }}</p>
      </div>
      <Button as-child>
        <NuxtLink :to="localePath(TOOL)">
          {{ name(TOOL) }}
          <ArrowRight />
        </NuxtLink>
      </Button>
    </div>

    <RelatedTools :tools="['/pdf/bank-statement-to-excel', '/pdf/unlock', '/pdf/to-excel', '/image/to-excel']" />
  </article>
</template>
