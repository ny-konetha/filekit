<script setup lang="ts">
import { ArrowRight, ScrollText } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { locale, localePath, t } from '@/lib/i18n'
import { findGuide, findTool } from '@/lib/tools'

// Written for people in the US, Canada and Australia who need to edit a PDF
// as a Word document. Be honest about what isn't copied (pictures), keep the
// steps true to the tool (limits) when it changes, and update `updated` in
// lib/tools.ts.

const PATH = '/guides/pdf-to-word'
useGuideSeo(PATH)
const guide = findGuide(PATH)

const TOOL = '/pdf/to-word'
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
        {{ t('A PDF is great for sending and printing, but hard to change. Copy its text into Word and you get broken lines, lost headings and tables that fall apart. Here is how to turn a PDF into a Word document you can actually edit, which method suits your file, and what to check before you send it on.') }}
      </p>

      <div class="bg-muted/50 rounded-lg border p-5">
        <h2 class="!pt-0">{{ t('In short') }}</h2>
        <ol>
          <li>{{ t('Make sure you need Word: for a few small changes, editing the PDF is quicker.') }}</li>
          <li>{{ t('Remove the password, if it has one.') }}</li>
          <li>
            {{ t('Convert it with') }} <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink>{{ t(', free and without signing up.') }}
          </li>
          <li>{{ t('Read the document through, add back any pictures, and save it.') }}</li>
        </ol>
      </div>

      <h2>{{ t('Three ways to turn a PDF into a Word document') }}</h2>
      <ul>
        <li>
          <strong>{{ t('Open it in Word.') }}</strong>
          {{ t('Word for Windows can open a PDF directly: choose File › Open and pick the PDF, and Word turns it into an editable document. It works best with simple, mostly text documents; tables and complex layouts often come out jumbled. You need Word installed on a computer.') }}
        </li>
        <li>
          <strong>{{ t('Google Docs.') }}</strong>
          {{ t('Upload the PDF to Google Drive, right-click it and choose Open with › Google Docs. Google reads the text, even from scans, but drops most of the formatting: tables, columns and fonts usually have to be rebuilt by hand.') }}
        </li>
        <li>
          <strong>{{ t('An online converter.') }}</strong>
          {{ t('Works on any computer or phone, keeps paragraphs, headings, fonts, colors and tables, and reads scans too. The rest of this guide uses') }}
          <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink>{{ t(', which is free and needs no account.') }}
        </li>
      </ul>

      <h2>{{ t('1. Decide whether you need Word at all') }}</h2>
      <p>
        {{ t('To fix a typo, change a date or fill in a few fields, editing the PDF itself is often quicker, and the layout stays exactly as it is. With') }}
        <NuxtLink :to="localePath('/pdf/edit')">{{ name('/pdf/edit') }}</NuxtLink>{{ t(', you white out the old text and type the new text on top. To sign a document, use') }}
        <NuxtLink :to="localePath('/pdf/sign')">{{ name('/pdf/sign') }}</NuxtLink>{{ t('.') }}
      </p>
      <p>
        {{ t('Convert to Word when you need to rewrite whole paragraphs, reuse the text in another document, or update a document whose original Word file is lost.') }}
      </p>

      <h2>{{ t('2. Check what kind of PDF you have') }}</h2>
      <p>
        {{ t('Try to select a word in the PDF with your mouse. If you can, it\'s a digital PDF: its text is copied exactly, and converting it takes a moment. If you can\'t, it\'s a scan or a photo of paper, and the text has to be recognized from the image (OCR). That works too, in English, Chinese and Khmer, but takes a few seconds per page and can make mistakes on blurry scans.') }}
      </p>

      <h2>{{ t('3. Prepare the PDF') }}</h2>
      <ul>
        <li>
          <strong>{{ t('Password-protected?') }}</strong>
          {{ t('If the PDF asks for a password when you open it, remove it first with') }}
          <NuxtLink :to="localePath('/pdf/unlock')">{{ name('/pdf/unlock') }}</NuxtLink>{{ t(': you enter the password once, and the unlocked copy opens without it.') }}
        </li>
        <li>
          <strong>{{ t('Too long?') }}</strong>
          {{ t('You can convert up to 50 pages at a time, or 10 if the PDF is scanned. Remove the pages you don\'t need with') }}
          <NuxtLink :to="localePath('/pdf/delete-pages')">{{ name('/pdf/delete-pages') }}</NuxtLink>{{ t(', or split the PDF with') }}
          <NuxtLink :to="localePath('/pdf/split')">{{ name('/pdf/split') }}</NuxtLink> {{ t('and convert the parts.') }}
        </li>
        <li>
          <strong>{{ t('Text in Khmer?') }}</strong>
          {{ t('Khmer is read again from the page so that it comes out right, which takes longer: up to about one full page of Khmer per PDF. Split longer Khmer documents into parts of about a page.') }}
        </li>
      </ul>

      <h2>{{ t('4. Convert it to Word') }}</h2>
      <ol>
        <li>
          {{ t('Open') }} <NuxtLink :to="localePath(TOOL)">{{ name(TOOL) }}</NuxtLink> {{ t('and add your PDF by dragging it onto the page or choosing it from your device.') }}
        </li>
        <li>{{ t('Press "Convert to Word" and download the DOCX file. It opens in Word, Google Docs, Pages and LibreOffice.') }}</li>
      </ol>
      <p>
        {{ t('Lines are joined back into paragraphs, so the text flows when you edit it instead of breaking at the end of every line. Headings, fonts, sizes, bold and italic text, colors and tables are kept, including tables in PDFs printed from Chrome or Edge.') }}
      </p>

      <h2>{{ t('5. Add back pictures and read it through') }}</h2>
      <p>{{ t('Pictures, logos and drawings are not copied, only the text and tables. To put a picture back:') }}</p>
      <ol>
        <li>
          {{ t('Save the page as an image with') }} <NuxtLink :to="localePath('/pdf/to-images')">{{ name('/pdf/to-images') }}</NuxtLink>{{ t(', and cut out the picture with') }}
          <NuxtLink :to="localePath('/image/crop')">{{ name('/image/crop') }}</NuxtLink>{{ t('.') }}
        </li>
        <li>{{ t('In Word, choose Insert › Pictures and place it where it belongs.') }}</li>
      </ol>
      <p>
        {{ t('Then read the document through once, above all if the PDF was scanned: check names, numbers and dates, and anything that matters before you send it on.') }}
      </p>

      <h2>{{ t('6. Save it, and turn it back into a PDF if needed') }}</h2>
      <p>
        {{ t('Save your edited document as a Word file. To send it as a PDF again, choose File › Save As in Word and pick PDF, or use') }}
        <NuxtLink :to="localePath('/pdf/from-word')">{{ name('/pdf/from-word') }}</NuxtLink> {{ t('if you don\'t have Word.') }}
      </p>

      <h2>{{ t('Common problems') }}</h2>
      <ul>
        <li>
          <strong>{{ t('The pages don\'t break where they did in the PDF.') }}</strong>
          {{ t('A PDF fixes everything in place, while a Word document lets text flow from page to page, so page breaks and spacing can differ a little. That\'s normal: the content and its formatting are there, ready to edit.') }}
        </li>
        <li>
          <strong>{{ t('Some words are wrong.') }}</strong>
          {{ t('This happens mostly with blurry, skewed or low-resolution scans. Scan the page again, straight and at 300 dpi or more, and convert it again.') }}
        </li>
        <li>
          <strong>{{ t('You need the tables in a spreadsheet.') }}</strong>
          {{ t('Use') }} <NuxtLink :to="localePath('/pdf/to-excel')">{{ name('/pdf/to-excel') }}</NuxtLink>{{ t(': numbers become real numbers you can calculate with.') }}
        </li>
        <li>
          <strong>{{ t('You only have a photo of the document.') }}</strong>
          {{ t('Use') }} <NuxtLink :to="localePath('/image/to-word')">{{ name('/image/to-word') }}</NuxtLink>{{ t(', with the photo taken straight on and the whole page in the picture.') }}
        </li>
        <li>
          <strong>{{ t('Is it safe to upload a PDF?') }}</strong>
          {{ t('Your file is sent over an encrypted connection, used only to create your document, and deleted afterwards. The') }}
          <NuxtLink :to="localePath('/privacy')">{{ t('Privacy Policy') }}</NuxtLink> {{ t('explains exactly how files are handled.') }}
        </li>
      </ul>
    </ProseContent>

    <div class="bg-muted/50 flex flex-col items-start gap-4 rounded-lg border p-6 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-center gap-3">
        <ScrollText class="size-6 shrink-0" />
        <p class="font-medium">{{ t('Ready? Convert your PDF now: a text PDF takes only a moment.') }}</p>
      </div>
      <Button as-child>
        <NuxtLink :to="localePath(TOOL)">
          {{ name(TOOL) }}
          <ArrowRight />
        </NuxtLink>
      </Button>
    </div>

    <RelatedTools :tools="['/pdf/to-word', '/pdf/edit', '/pdf/from-word', '/image/to-word']" />
  </article>
</template>
