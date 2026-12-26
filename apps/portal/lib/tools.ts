// Every tool's page, in one plain list (no components), so the server can read
// it too: the sitemap is built from it. Icons are added in navigation.ts.

// Text is marked for translation here and translated where it's shown (lib/i18n.ts).
import { msg } from '@/lib/i18n'

export const SITE_NAME = 'Filekit'
export const SITE_TAGLINE = msg('Free Online PDF, Word, Excel & Image Tools')
export const SITE_DESCRIPTION
  = msg('Free online tools for PDF, Word, Excel, PowerPoint and images: convert, merge, compress, edit and sign files. No sign-up, no watermarks, nothing to install.')

/** Forwarded to the owner's inbox by Cloudflare Email Routing */
export const SITE_EMAIL = 'contact@filekit.tools'

/** Pages about the site itself: in the footer and the sitemap */
export const sitePages = [
  { to: '/about', title: msg('About') },
  { to: '/contact', title: msg('Contact') },
  { to: '/privacy', title: msg('Privacy Policy') },
  { to: '/terms', title: msg('Terms of Use') },
]

/** Step-by-step guides: in the footer and the sitemap, each linked from its tool's page. */
export interface Guide {
  to: string
  /** The page heading and the footer link */
  title: string
  /** Search result title and description (120–160 characters) */
  seoTitle: string
  seoDescription: string
  /** When it was first published and last changed (YYYY-MM-DD) */
  published: string
  updated: string
}

export const guides: Guide[] = [
  {
    to: '/guides/bank-statement-to-excel',
    title: msg('How to Convert a Bank Statement to Excel'),
    seoTitle: msg('How to Convert a Bank Statement PDF to Excel'),
    seoDescription: msg('Turn a bank statement PDF into an Excel spreadsheet: download it, convert it for free, check that the balances add up, and sort your dates and spending.'),
    published: '2026-12-23',
    updated: '2026-12-23',
  },
  {
    to: '/guides/pdf-to-excel',
    title: msg('How to Convert a PDF to Excel'),
    seoTitle: msg('How to Convert a PDF to Excel for Free (Even Scanned PDFs)'),
    seoDescription: msg('Three ways to convert a PDF to an Excel spreadsheet, which one suits your file, and how to check the numbers, fix dates and open the result in Google Sheets.'),
    published: '2026-12-24',
    updated: '2026-12-24',
  },
  {
    to: '/guides/pdf-to-word',
    title: msg('How to Convert a PDF to Word'),
    seoTitle: msg('How to Convert a PDF to an Editable Word Document, Free'),
    seoDescription: msg('Turn a PDF, even a scanned one, into a Word document you can edit: three ways compared, keeping headings and tables, adding back pictures, and common problems.'),
    published: '2026-12-24',
    updated: '2026-12-24',
  },
]

export function findGuide(to: string): Guide {
  const guide = guides.find(g => g.to === to)
  if (!guide)
    throw new Error(`No guide for ${to}: add it to lib/tools.ts`)
  return guide
}

export type ToolGroup = 'Image' | 'PDF' | 'Office'

export interface Tool {
  to: string
  /** Where it's listed on the home page, the footer and the About page (menus: navigation.ts) */
  group: ToolGroup
  /**
   * Where files are processed: 'browser' tools never upload anything,
   * 'server' tools send the file to our API. Shown on the privacy page: keep it true.
   */
  runs: 'browser' | 'server'
  /** Short name: navbar, cards and the page heading */
  title: string
  /** One line for the navbar and the home page cards */
  description: string
  /** What else people call it, with commas between: for the search box (toolSearch.ts) */
  keywords: string
  /** Search result title (before " · Filekit"): what people search for, under ~50 characters */
  seoTitle: string
  /** Search result snippet: 120–160 characters */
  seoDescription: string
}

export const tools: Tool[] = [
  {
    to: '/image/extract-text',
    group: 'Image',
    runs: 'server',
    title: msg('Extract Text from an Image'),
    description: msg('Pull text out of photos, screenshots and scans with OCR.'),
    keywords: msg('ocr, copy text from photo, picture to text, jpg to text, read text, transcribe, scan, khmer ocr, khmer'),
    seoTitle: msg('Image to Text Converter: Free Online OCR'),
    seoDescription:
      msg('Extract text from photos, screenshots and scans online for free. Upload a JPG, PNG or WebP and copy the text in seconds. English, Chinese and Khmer.'),
  },
  {
    to: '/image/compress',
    group: 'Image',
    runs: 'browser',
    title: msg('Compress Images'),
    description: msg('Make JPG, PNG, WebP and HEIC images smaller, right in your browser.'),
    keywords: msg('reduce size, shrink, smaller, optimize, photo, picture, jpg, jpeg, png, webp, heic'),
    seoTitle: msg('Compress Images: Reduce JPG & PNG Size, Free'),
    seoDescription:
      msg('Compress JPG, PNG, WebP and HEIC images online for free. Reduce file size for email and the web. Images are processed in your browser, never uploaded.'),
  },
  {
    to: '/image/resize',
    group: 'Image',
    runs: 'browser',
    title: msg('Resize Images'),
    description: msg('Change image size by percentage or to an exact width and height.'),
    keywords: msg('change size, dimensions, width, height, pixels, scale, enlarge, smaller, photo, picture'),
    seoTitle: msg('Resize Image: Change Image Size Online, Free'),
    seoDescription:
      msg('Resize JPG, PNG, WebP and HEIC images online for free, by percentage or in pixels. Resize many images at once in your browser. Nothing is uploaded.'),
  },
  {
    to: '/image/crop',
    group: 'Image',
    runs: 'browser',
    title: msg('Crop Image'),
    description: msg('Cut an image to the part you want, in any shape or exact size.'),
    keywords: msg('cut, trim, square, circle, round, profile photo, picture, aspect ratio'),
    seoTitle: msg('Crop Image Online: Square, 16:9 or Any Size, Free'),
    seoDescription:
      msg('Crop images online for free: drag to select, pick square, 4:3, 16:9 or story shapes, or type an exact size. Rotate and flip too. Nothing is uploaded.'),
  },
  {
    to: '/image/remove-background',
    group: 'Image',
    runs: 'server',
    title: msg('Remove Background'),
    description: msg('Cut out the subject of a photo, with a transparent or coloured background.'),
    keywords: msg('background remover, transparent png, cut out, erase, white background, product photo, picture, image'),
    seoTitle: msg('Remove Image Background Online, Free'),
    seoDescription:
      msg('Remove the background from photos online for free. Cut out people, animals and products, then download a transparent PNG or add a white or coloured background.'),
  },
  {
    to: '/image/passport-photo',
    group: 'Image',
    runs: 'server',
    title: msg('Passport Photo Maker'),
    description: msg('Make a US 2x2 or Australian passport photo at the official size.'),
    keywords: msg('passport photo, id photo, passport picture, photo for passport, passport photo size, print passport photo'),
    seoTitle: msg('Free Passport Photo Maker Online: Size, Crop, Print'),
    seoDescription:
      msg('Make a passport photo online for free for the US or Australia. Your photo is cropped and your head sized automatically, ready to upload or print; nothing else is changed.'),
  },
  {
    to: '/image/us-passport-photo',
    group: 'Image',
    runs: 'server',
    title: msg('US Passport Photo'),
    description: msg('Make a 2x2 inch US passport photo, ready to upload or print.'),
    keywords: msg('us passport photo, 2x2 photo, 2x2 inch, 2 by 2 photo, american passport, passport renewal, 51x51 mm'),
    seoTitle: msg('2x2 Passport Photo Maker: Free US Passport Photo'),
    seoDescription:
      msg('Make a 2x2 inch US passport photo online for free. Your head is sized to the State Department rules, ready for an online renewal or to print at a pharmacy.'),
  },
  {
    to: '/image/australian-passport-photo',
    group: 'Image',
    runs: 'server',
    title: msg('Australian Passport Photo'),
    description: msg('Make a 35x45 mm Australian passport photo, with a print sheet of 6.'),
    keywords: msg('australian passport photo, 35x45 photo, 35 x 45 mm, australia, aus passport, passport photo australia'),
    seoTitle: msg('Australian Passport Photo Maker: Free 35x45 mm'),
    seoDescription:
      msg('Make an Australian passport photo online for free: 35 x 45 mm with your face the official size, plus a 10 x 15 cm print sheet with 6 copies for a photo lab.'),
  },
  {
    to: '/image/convert',
    group: 'Image',
    runs: 'browser',
    title: msg('Convert Images'),
    description: msg('Convert HEIC to JPG, PNG to WebP, WebP to JPG and more.'),
    keywords: msg('change format, png to jpg, jpg to png, webp to jpg, png to webp, avif, picture, jpeg'),
    seoTitle: msg('Image Converter: PNG, JPG and WebP Online, Free'),
    seoDescription:
      msg('Convert images online for free: PNG to JPG, JPG to PNG, WebP to JPG, PNG to WebP and more. Converts in your browser, so your images are never uploaded.'),
  },
  {
    to: '/image/heic-to-jpg',
    group: 'Image',
    runs: 'browser',
    title: msg('HEIC to JPG'),
    description: msg('Turn HEIC photos from an iPhone or Samsung phone into JPGs that open everywhere.'),
    keywords: msg('heic to jpeg, heif to jpg, iphone photo to jpg, convert heic, open heic on windows, heic converter'),
    seoTitle: msg('HEIC to JPG: Convert iPhone Photos to JPG Online, Free'),
    seoDescription:
      msg('Convert HEIC to JPG online for free. Turn many iPhone or Samsung photos into JPGs at once, right in your browser: your photos are never uploaded. No sign-up.'),
  },
  {
    to: '/image/to-pdf',
    group: 'Image',
    runs: 'server',
    title: msg('Convert Images to PDF'),
    description: msg('Combine photos, scans or screenshots into a single PDF.'),
    keywords: msg('png to pdf, webp to pdf, photo to pdf, picture to pdf, scan to pdf, screenshot to pdf'),
    seoTitle: msg('Image to PDF Converter: Photos, PNG & Scans to PDF'),
    seoDescription:
      msg('Convert images to PDF online for free: PNG, WebP, TIFF, photos, scans and screenshots. Combine several into one PDF, in any order, at full quality.'),
  },
  {
    to: '/image/jpg-to-pdf',
    group: 'Image',
    runs: 'server',
    title: msg('JPG to PDF'),
    description: msg('Turn JPG photos into one PDF, a page per photo, at full quality.'),
    keywords: msg('jpeg to pdf, jpg to pdf converter, combine jpg, merge jpg, photos to pdf, pictures to pdf, heic to pdf'),
    seoTitle: msg('JPG to PDF: Convert JPG Images to PDF Online Free'),
    seoDescription:
      msg('Convert JPG to PDF online for free. Combine several JPG photos into one PDF, in any order, without losing quality. No sign-up and no watermarks.'),
  },
  {
    to: '/image/to-text-pdf',
    group: 'Image',
    runs: 'server',
    title: msg('Image to Text PDF'),
    description: msg('Read the text in images with OCR and save it as a clean PDF document.'),
    keywords: msg('searchable pdf, ocr, scan to pdf, photo to pdf, picture, selectable text, khmer ocr, khmer'),
    seoTitle: msg('Image to Text PDF: Scans to Searchable PDF'),
    seoDescription:
      msg('Turn photos and scans in English, Chinese or Khmer into a PDF with real, selectable text. Keep the original layout or get clean paragraphs. Free.'),
  },
  {
    to: '/image/qr-code',
    group: 'Image',
    runs: 'browser',
    title: msg('QR Code Generator'),
    description: msg('Make a QR code for a link, Wi-Fi, contact and more.'),
    keywords: msg('qr maker, create qr, barcode, link, url, wifi, contact card'),
    seoTitle: msg('Free QR Code Generator: Links, Wi-Fi, Contacts'),
    seoDescription:
      msg('Create QR codes for free: links, text, Wi-Fi, email, phone and contact cards. Custom colours, PNG and SVG download. No sign-up, never expires.'),
  },
  {
    to: '/pdf/merge',
    group: 'PDF',
    runs: 'server',
    title: msg('Merge PDF'),
    description: msg('Combine several PDFs into one file, in the order you choose.'),
    keywords: msg('combine, join, put together, unite, add pdf, several into one'),
    seoTitle: msg('Merge PDF: Combine PDF Files Online, Free'),
    seoDescription:
      msg('Merge PDF files online for free. Combine up to 20 PDFs into one document in any order. Pages, text and quality are kept exactly as they are.'),
  },
  {
    to: '/pdf/split',
    group: 'PDF',
    runs: 'server',
    title: msg('Split PDF'),
    description: msg('Split a PDF into pages or ranges, or extract just the pages you need.'),
    keywords: msg('separate, divide, extract pages, cut, break up, save pages'),
    seoTitle: msg('Split PDF: Extract Pages from a PDF, Free'),
    seoDescription:
      msg('Split a PDF online for free: save every page as its own PDF, split by page ranges, or extract selected pages into a new PDF. No quality loss.'),
  },
  {
    to: '/pdf/organize',
    group: 'PDF',
    runs: 'browser',
    title: msg('Organize PDF'),
    description: msg('Reorder, rotate and delete PDF pages with a visual page view.'),
    keywords: msg('reorder pages, rearrange, move pages, sort, insert pages, arrange, order'),
    seoTitle: msg('Organize PDF: Reorder, Rotate & Delete Pages'),
    seoDescription:
      msg('Organize PDF pages online for free: drag pages into a new order, rotate and delete them, then save. Works in your browser, so your PDF is never uploaded.'),
  },
  {
    to: '/pdf/rotate',
    group: 'PDF',
    runs: 'browser',
    title: msg('Rotate PDF'),
    description: msg('Turn PDF pages the right way up, one page or all of them.'),
    keywords: msg('turn, sideways, upside down, landscape, portrait, flip, orientation'),
    seoTitle: msg('Rotate PDF: Rotate PDF Pages Online, Free'),
    seoDescription:
      msg('Rotate PDF pages online for free. Turn all pages or only the sideways ones, and save the rotation permanently. No upload: it runs in your browser.'),
  },
  {
    to: '/pdf/delete-pages',
    group: 'PDF',
    runs: 'browser',
    title: msg('Delete PDF Pages'),
    description: msg('Remove unwanted pages from a PDF in a few clicks.'),
    keywords: msg('remove pages, erase, take out, cut pages'),
    seoTitle: msg('Delete PDF Pages: Remove Pages from a PDF, Free'),
    seoDescription:
      msg('Delete pages from a PDF online for free. See every page, select the ones to remove and save a new PDF. Your file never leaves your device.'),
  },
  {
    to: '/pdf/page-numbers',
    group: 'PDF',
    runs: 'browser',
    title: msg('Add Page Numbers'),
    description: msg('Number the pages of a PDF, with the position and style you choose.'),
    keywords: msg('number pages, numbering, pagination, footer'),
    seoTitle: msg('Add Page Numbers to PDF Online, Free'),
    seoDescription:
      msg('Add page numbers to a PDF for free. Choose the position, format and size, skip the cover page or start at any number. Runs in your browser: nothing is uploaded.'),
  },
  {
    to: '/pdf/watermark',
    group: 'PDF',
    runs: 'browser',
    title: msg('Watermark PDF'),
    description: msg('Stamp text or your logo across the pages of a PDF.'),
    keywords: msg('stamp, logo, draft, confidential, copy protection, text over pages'),
    seoTitle: msg('Watermark PDF Online: Add Text or Logo, Free'),
    seoDescription:
      msg('Add a watermark to a PDF for free: text like CONFIDENTIAL or DRAFT, or your logo. Choose size, angle, colour and transparency. Nothing is uploaded.'),
  },
  {
    to: '/pdf/edit',
    group: 'PDF',
    runs: 'browser',
    title: msg('Edit PDF'),
    description: msg('Add text, pictures and signatures, white-out, highlights and boxes.'),
    keywords: msg('write on pdf, add text, type, fill in form, change, annotate, draw, picture, highlight, whiteout'),
    seoTitle: msg('Edit PDF Online: Add Text, White-out & Images, Free'),
    seoDescription:
      msg('Edit a PDF for free in your browser: add text, pictures and your signature, cover mistakes with white-out, highlight and draw boxes. Nothing is uploaded.'),
  },
  {
    to: '/pdf/redact',
    group: 'PDF',
    runs: 'browser',
    title: msg('Redact PDF'),
    description: msg('Black out private information and remove it for good.'),
    keywords: msg('black out, hide text, censor, remove private information, cover, anonymize'),
    seoTitle: msg('Redact PDF Online: Black Out Text for Good, Free'),
    seoDescription:
      msg('Redact a PDF for free: black out names, numbers and pictures, or find and mark a word on every page. Really removed, not just covered. Nothing is uploaded.'),
  },
  {
    to: '/pdf/sign',
    group: 'PDF',
    runs: 'browser',
    title: msg('Sign PDF'),
    description: msg('Draw, type or upload your signature and place it on a PDF.'),
    keywords: msg('signature, e-sign, esign, electronic signature, initials, autograph, contract'),
    seoTitle: msg('Sign PDF Online: Add Your Signature, Free'),
    seoDescription:
      msg('Sign a PDF for free without printing: draw, type or upload your signature, place it on any page and add the date. Nothing is uploaded.'),
  },
  {
    to: '/pdf/compress',
    group: 'PDF',
    runs: 'server',
    title: msg('Compress PDF'),
    description: msg('Make a PDF smaller for email and uploads, with sharp text.'),
    keywords: msg('reduce size, shrink, smaller, make pdf smaller, optimize, email attachment, too large'),
    seoTitle: msg('Compress PDF: Reduce PDF File Size Online, Free'),
    seoDescription:
      msg('Compress PDF files online for free. Shrink scanned and image-heavy PDFs by up to 90% for email and uploads. Text stays sharp and selectable.'),
  },
  {
    to: '/pdf/compress-to-size',
    group: 'PDF',
    runs: 'server',
    title: msg('Compress PDF to a Size'),
    description: msg('Shrink a PDF to 100 KB, 1 MB or any size an upload form allows.'),
    keywords: msg('compress pdf to 100kb, 200kb, 500kb, 1mb, 2mb, reduce pdf size, pdf size limit, upload form, kb'),
    seoTitle: msg('Compress PDF to 100KB, 200KB, 500KB or 1MB Online Free'),
    seoDescription:
      msg('Compress a PDF to 100 KB, 200 KB, 1 MB or any size you need, online and free. Keeps the best quality that fits. No sign-up and no watermarks.'),
  },
  {
    to: '/pdf/protect',
    group: 'PDF',
    runs: 'server',
    title: msg('Protect PDF'),
    description: msg('Add a password to a PDF and restrict printing or copying.'),
    keywords: msg('password, lock, encrypt, secure, security, add password'),
    seoTitle: msg('Protect PDF: Add a Password to a PDF, Free'),
    seoDescription:
      msg('Password protect a PDF online for free with AES-256 encryption. Optionally block printing, copying and editing. No sign-up, no watermarks.'),
  },
  {
    to: '/pdf/unlock',
    group: 'PDF',
    runs: 'server',
    title: msg('Unlock PDF'),
    description: msg('Remove the password and restrictions from a PDF you can open.'),
    keywords: msg('remove password, decrypt, open locked pdf, restrictions, security'),
    seoTitle: msg('Unlock PDF: Remove a PDF Password, Free'),
    seoDescription:
      msg('Remove the password and printing or copying restrictions from a PDF online for free. Enter the password once and get a PDF that opens freely.'),
  },
  {
    to: '/pdf/to-images',
    group: 'PDF',
    runs: 'browser',
    title: msg('PDF to Images'),
    description: msg('Save PDF pages as JPG or PNG images, right in your browser.'),
    keywords: msg('pdf to png, pdf to image, pdf to picture, photo, save pages as pictures'),
    seoTitle: msg('PDF to PNG & Images: Save PDF Pages as Pictures'),
    seoDescription:
      msg('Convert PDF pages to PNG or JPG images online for free, at up to 300 DPI. Choose the pages you need. Runs in your browser: your PDF is never uploaded.'),
  },
  {
    to: '/pdf/to-jpg',
    group: 'PDF',
    runs: 'browser',
    title: msg('PDF to JPG'),
    description: msg('Save PDF pages as JPG images, right in your browser.'),
    keywords: msg('pdf to jpeg, pdf to jpg converter, pdf page to jpg, pdf to photo, save pdf as jpg'),
    seoTitle: msg('PDF to JPG: Convert PDF Pages to JPG Images, Free'),
    seoDescription:
      msg('Convert PDF to JPG online for free. Save every page or just the ones you choose as JPG images, up to 300 DPI. Runs in your browser: nothing is uploaded.'),
  },
  {
    to: '/pdf/extract-text',
    group: 'PDF',
    runs: 'server',
    title: msg('Extract Text from PDF'),
    description: msg('Get the text out of any PDF, including scanned documents.'),
    keywords: msg('pdf to text, copy text, txt, ocr, scan, read'),
    seoTitle: msg('Extract Text from PDF: Free PDF to Text'),
    seoDescription:
      msg('Copy the text from any PDF online for free, including scanned PDFs with OCR. Upload a PDF and get its text page by page in seconds.'),
  },
  {
    to: '/pdf/from-word',
    group: 'Office',
    runs: 'server',
    title: msg('Word to PDF'),
    description: msg('Convert DOCX and DOC files to PDF, with their layout kept.'),
    keywords: msg('docx to pdf, doc to pdf, document, office, microsoft'),
    seoTitle: msg('Word to PDF Converter: DOCX & DOC to PDF, Free'),
    seoDescription:
      msg('Convert Word to PDF online for free. DOCX and DOC files keep their fonts, tables, pictures, headers and page numbers. No sign-up, no watermarks.'),
  },
  {
    to: '/pdf/from-powerpoint',
    group: 'Office',
    runs: 'server',
    title: msg('PowerPoint to PDF'),
    description: msg('Convert PPTX and PPT slides to PDF, one page per slide.'),
    keywords: msg('pptx to pdf, ppt to pdf, slides to pdf, presentation, slideshow, office, microsoft'),
    seoTitle: msg('PowerPoint to PDF Converter: PPTX & PPT, Free'),
    seoDescription:
      msg('Convert PowerPoint to PDF online for free. PPTX and PPT slides keep their fonts, pictures, charts and tables. No sign-up, no watermarks.'),
  },
  {
    to: '/pdf/from-excel',
    group: 'Office',
    runs: 'server',
    title: msg('Excel to PDF'),
    description: msg('Convert XLSX and XLS sheets to PDF, with all columns on the page.'),
    keywords: msg('xlsx to pdf, xls to pdf, spreadsheet to pdf, workbook, sheet, table, office, microsoft'),
    seoTitle: msg('Excel to PDF Converter: Fit Columns, XLSX & XLS, Free'),
    seoDescription:
      msg('Convert Excel to PDF online for free. All columns fit on the page, and charts, colours and number formats are kept. No sign-up, no watermarks.'),
  },
  {
    to: '/pdf/from-document',
    group: 'Office',
    runs: 'server',
    title: msg('Pages, ODT & RTF to PDF'),
    description: msg('Convert Pages, Numbers, OpenDocument (ODT, ODS, ODP) and RTF files to PDF.'),
    keywords: msg('pages to pdf, numbers to pdf, odt to pdf, ods to pdf, odp to pdf, rtf to pdf, opendocument, libreoffice, apple, iwork'),
    seoTitle: msg('Pages, ODT & RTF to PDF Converter, Free'),
    seoDescription:
      msg('Convert Pages, Numbers, ODT, ODS, ODP and RTF files to PDF online for free, without Apple\'s apps or LibreOffice. No sign-up, no watermarks.'),
  },
  {
    to: '/office/winmail-dat-opener',
    group: 'Office',
    runs: 'browser',
    title: msg('Winmail.dat Opener'),
    description: msg('Get the attachments and message out of a winmail.dat file from Outlook.'),
    keywords: msg('winmail.dat, tnef, outlook attachment, att00001.dat, email attachment, open dat file'),
    seoTitle: msg('Winmail.dat Opener: Get Your Attachments, Free'),
    seoDescription:
      msg('Open a winmail.dat file online for free and download the attachments inside, plus the message text. It works in your browser, so the email is never uploaded.'),
  },
  {
    to: '/pdf/to-word',
    group: 'Office',
    runs: 'server',
    title: msg('PDF to Word'),
    description: msg('Convert a PDF, even a scanned one, into an editable Word document.'),
    keywords: msg('pdf to docx, pdf to doc, editable document, office, microsoft'),
    seoTitle: msg('PDF to Word Converter: Editable DOCX, Free'),
    seoDescription:
      msg('Convert PDF to Word online for free. Keeps paragraphs, headings, fonts, colours and tables, and reads scanned PDFs with OCR.'),
  },
  {
    to: '/pdf/to-excel',
    group: 'Office',
    runs: 'server',
    title: msg('PDF to Excel'),
    description: msg('Convert the tables in a PDF, even a scanned one, into Excel.'),
    keywords: msg('pdf to xlsx, pdf to spreadsheet, pdf to google sheets, table, xls, csv, office'),
    seoTitle: msg('PDF to Excel Online Free: Convert Tables to XLSX'),
    seoDescription:
      msg('Convert PDF to Excel online for free. Turn PDF tables, even scanned ones, into a spreadsheet you can edit and calculate with. No sign-up, no watermarks.'),
  },
  {
    to: '/pdf/bank-statement-to-excel',
    group: 'Office',
    runs: 'server',
    title: msg('Bank Statement to Excel'),
    description: msg('Turn a PDF bank statement into a spreadsheet of transactions.'),
    keywords: msg('bank statement to csv, statement pdf to excel, credit card statement, transactions, bookkeeping, accounting, budget, taxes, xlsx'),
    seoTitle: msg('Convert Bank Statement PDF to Excel Online Free'),
    seoDescription:
      msg('Convert bank statement PDFs to Excel online for free. Dates, descriptions, debits, credits and balances in their own columns, as numbers. Scans work too.'),
  },
  {
    to: '/image/to-word',
    group: 'Office',
    runs: 'server',
    title: msg('Image to Word'),
    description: msg('Turn a photo or scan of a document into an editable Word file.'),
    keywords: msg('photo to word, picture to word, jpg to word, docx, editable document, ocr, scan'),
    seoTitle: msg('Image to Word: Convert Photos and Scans to DOCX'),
    seoDescription:
      msg('Convert photos, scans and screenshots of documents to editable Word files online for free. OCR keeps headings, bold text, alignment and tables.'),
  },
  {
    to: '/image/to-excel',
    group: 'Office',
    runs: 'server',
    title: msg('Image to Excel'),
    description: msg('Turn a photo or screenshot of a table into an Excel spreadsheet.'),
    keywords: msg('photo to excel, picture to excel, jpg to excel, png to excel, screenshot to excel, receipt to excel, table, spreadsheet, xlsx, google sheets, ocr'),
    seoTitle: msg('Image to Excel Online Free: Photo to Spreadsheet'),
    seoDescription:
      msg('Convert an image to Excel online for free. Turn a photo, screenshot or receipt of a table into an XLSX spreadsheet with real numbers. No sign-up, no watermarks.'),
  },
]

export function findTool(to: string): Tool {
  const tool = tools.find(t => t.to === to)
  if (!tool)
    throw new Error(`No tool for ${to}: add it to lib/tools.ts`)
  return tool
}
