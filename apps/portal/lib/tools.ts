// Every tool's page, in one plain list (no components), so the server can read
// it too: the sitemap is built from it. Icons are added in navigation.ts.

export const SITE_NAME = 'Filekit'
export const SITE_TAGLINE = 'Free Online Image & PDF Tools'
export const SITE_DESCRIPTION
  = 'Free online tools for your files: extract text from images and PDFs with OCR, compress, resize and convert images, merge, split, organize and compress PDFs and more. Nothing to install: it all works in your browser.'

/** Forwarded to the owner's inbox by Cloudflare Email Routing */
export const SITE_EMAIL = 'contact@filekit.tools'

/** Pages about the site itself: in the footer and the sitemap */
export const sitePages = [
  { to: '/about', title: 'About' },
  { to: '/contact', title: 'Contact' },
  { to: '/privacy', title: 'Privacy Policy' },
]

export type ToolGroup = 'Image' | 'PDF'

export interface Tool {
  to: string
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
    title: 'Extract Text from an Image',
    description: 'Pull text out of photos, screenshots and scans with OCR.',
    seoTitle: 'Image to Text Converter: Free Online OCR',
    seoDescription:
      'Extract text from photos, screenshots and scanned images online for free. Upload a JPG, PNG or WebP and copy the text in seconds. English and Chinese.',
  },
  {
    to: '/image/compress',
    group: 'Image',
    runs: 'browser',
    title: 'Compress Images',
    description: 'Make JPG, PNG, WebP and HEIC images smaller, right in your browser.',
    seoTitle: 'Compress Images: Reduce JPG & PNG Size, Free',
    seoDescription:
      'Compress JPG, PNG, WebP and HEIC images online for free. Reduce file size for email and the web. Images are processed in your browser, never uploaded.',
  },
  {
    to: '/image/resize',
    group: 'Image',
    runs: 'browser',
    title: 'Resize Images',
    description: 'Change image size by percentage or to an exact width and height.',
    seoTitle: 'Resize Image: Change Image Size Online, Free',
    seoDescription:
      'Resize JPG, PNG, WebP and HEIC images online for free, by percentage or in pixels. Resize many images at once in your browser. Nothing is uploaded.',
  },
  {
    to: '/image/crop',
    group: 'Image',
    runs: 'browser',
    title: 'Crop Image',
    description: 'Cut an image to the part you want, in any shape or exact size.',
    seoTitle: 'Crop Image Online: Square, 16:9 or Any Size, Free',
    seoDescription:
      'Crop images online for free: drag to select, pick square, 4:3, 16:9 or story shapes, or type an exact size. Rotate and flip too. Nothing is uploaded.',
  },
  {
    to: '/image/convert',
    group: 'Image',
    runs: 'browser',
    title: 'Convert Images',
    description: 'Convert HEIC to JPG, PNG to WebP, WebP to JPG and more.',
    seoTitle: 'Image Converter: HEIC to JPG, PNG to WebP, Free',
    seoDescription:
      'Convert images online for free: HEIC to JPG, PNG to WebP, WebP to JPG or PNG, and more. Converts in your browser, so your photos are never uploaded.',
  },
  {
    to: '/image/to-pdf',
    group: 'Image',
    runs: 'server',
    title: 'Convert Images to PDF',
    description: 'Combine photos, scans or screenshots into a single PDF.',
    seoTitle: 'Image to PDF Converter: JPG & PNG to PDF',
    seoDescription:
      'Convert JPG, PNG and other images to PDF online for free. Combine several photos or scans into one PDF, in any order, at full image quality.',
  },
  {
    to: '/image/to-text-pdf',
    group: 'Image',
    runs: 'server',
    title: 'Image to Text PDF',
    description: 'Read the text in images with OCR and save it as a clean PDF document.',
    seoTitle: 'Image to Text PDF: Scans to Searchable PDF',
    seoDescription:
      'Turn photos and scans into a PDF with real, selectable text. Keep the original layout, tables, font sizes and colours, or get clean paragraphs. Free.',
  },
  {
    to: '/image/to-excel',
    group: 'Image',
    runs: 'server',
    title: 'Image to Excel',
    description: 'Turn a photo or screenshot of a table into an Excel spreadsheet.',
    seoTitle: 'Image to Excel: Convert Table Images to XLSX',
    seoDescription:
      'Convert photos, scans and screenshots of tables to Excel online for free. Rows, columns and numbers are kept, ready to edit and calculate.',
  },
  {
    to: '/image/to-word',
    group: 'Image',
    runs: 'server',
    title: 'Image to Word',
    description: 'Turn a photo or scan of a document into an editable Word file.',
    seoTitle: 'Image to Word: Convert Photos and Scans to DOCX',
    seoDescription:
      'Convert photos, scans and screenshots of documents to editable Word files online for free. OCR keeps headings, bold text, alignment and tables.',
  },
  {
    to: '/image/qr-code',
    group: 'Image',
    runs: 'browser',
    title: 'QR Code Generator',
    description: 'Make a QR code for a link, Wi-Fi, contact and more.',
    seoTitle: 'Free QR Code Generator: Links, Wi-Fi, Contacts',
    seoDescription:
      'Create QR codes for free: links, text, Wi-Fi, email, phone and contact cards. Custom colours, PNG and SVG download. No sign-up, never expires.',
  },
  {
    to: '/pdf/merge',
    group: 'PDF',
    runs: 'server',
    title: 'Merge PDF',
    description: 'Combine several PDFs into one file, in the order you choose.',
    seoTitle: 'Merge PDF: Combine PDF Files Online, Free',
    seoDescription:
      'Merge PDF files online for free. Combine up to 20 PDFs into one document in any order. Pages, text and quality are kept exactly as they are.',
  },
  {
    to: '/pdf/split',
    group: 'PDF',
    runs: 'server',
    title: 'Split PDF',
    description: 'Split a PDF into pages or ranges, or extract just the pages you need.',
    seoTitle: 'Split PDF: Extract Pages from a PDF, Free',
    seoDescription:
      'Split a PDF online for free: save every page as its own PDF, split by page ranges, or extract selected pages into a new PDF. No quality loss.',
  },
  {
    to: '/pdf/organize',
    group: 'PDF',
    runs: 'browser',
    title: 'Organize PDF',
    description: 'Reorder, rotate and delete PDF pages with a visual page view.',
    seoTitle: 'Organize PDF: Reorder, Rotate & Delete Pages',
    seoDescription:
      'Organize PDF pages online for free: drag pages into a new order, rotate and delete them, then save. Works in your browser, so your PDF is never uploaded.',
  },
  {
    to: '/pdf/rotate',
    group: 'PDF',
    runs: 'browser',
    title: 'Rotate PDF',
    description: 'Turn PDF pages the right way up, one page or all of them.',
    seoTitle: 'Rotate PDF: Rotate PDF Pages Online, Free',
    seoDescription:
      'Rotate PDF pages online for free. Turn all pages or only the sideways ones, and save the rotation permanently. No upload: it runs in your browser.',
  },
  {
    to: '/pdf/delete-pages',
    group: 'PDF',
    runs: 'browser',
    title: 'Delete PDF Pages',
    description: 'Remove unwanted pages from a PDF in a few clicks.',
    seoTitle: 'Delete PDF Pages: Remove Pages from a PDF, Free',
    seoDescription:
      'Delete pages from a PDF online for free. See every page, select the ones to remove and save a new PDF. Your file never leaves your device.',
  },
  {
    to: '/pdf/page-numbers',
    group: 'PDF',
    runs: 'browser',
    title: 'Add Page Numbers',
    description: 'Number the pages of a PDF, with the position and style you choose.',
    seoTitle: 'Add Page Numbers to PDF Online, Free',
    seoDescription:
      'Add page numbers to a PDF for free. Choose the position, format and size, skip the cover page or start at any number. Runs in your browser: nothing is uploaded.',
  },
  {
    to: '/pdf/watermark',
    group: 'PDF',
    runs: 'browser',
    title: 'Watermark PDF',
    description: 'Stamp text or your logo across the pages of a PDF.',
    seoTitle: 'Watermark PDF Online: Add Text or Logo, Free',
    seoDescription:
      'Add a watermark to a PDF for free: text like CONFIDENTIAL or DRAFT, or your logo. Choose size, angle, colour and transparency. Nothing is uploaded.',
  },
  {
    to: '/pdf/edit',
    group: 'PDF',
    runs: 'browser',
    title: 'Edit PDF',
    description: 'Add text, pictures and signatures, white-out, highlights and boxes.',
    seoTitle: 'Edit PDF Online: Add Text, White-out & Images, Free',
    seoDescription:
      'Edit a PDF for free in your browser: add text, pictures and your signature, cover mistakes with white-out, highlight and draw boxes. Nothing is uploaded.',
  },
  {
    to: '/pdf/sign',
    group: 'PDF',
    runs: 'browser',
    title: 'Sign PDF',
    description: 'Draw, type or upload your signature and place it on a PDF.',
    seoTitle: 'Sign PDF Online: Add Your Signature, Free',
    seoDescription:
      'Sign a PDF for free without printing: draw, type or upload your signature, place it on any page and add the date. Nothing is uploaded.',
  },
  {
    to: '/pdf/compress',
    group: 'PDF',
    runs: 'server',
    title: 'Compress PDF',
    description: 'Make a PDF smaller for email and uploads, with sharp text.',
    seoTitle: 'Compress PDF: Reduce PDF File Size Online, Free',
    seoDescription:
      'Compress PDF files online for free. Shrink scanned and image-heavy PDFs by up to 90% for email and uploads. Text stays sharp and selectable.',
  },
  {
    to: '/pdf/protect',
    group: 'PDF',
    runs: 'server',
    title: 'Protect PDF',
    description: 'Add a password to a PDF and restrict printing or copying.',
    seoTitle: 'Protect PDF: Add a Password to a PDF, Free',
    seoDescription:
      'Password protect a PDF online for free with AES-256 encryption. Optionally block printing, copying and editing. Files are deleted right after.',
  },
  {
    to: '/pdf/unlock',
    group: 'PDF',
    runs: 'server',
    title: 'Unlock PDF',
    description: 'Remove the password and restrictions from a PDF you can open.',
    seoTitle: 'Unlock PDF: Remove a PDF Password, Free',
    seoDescription:
      'Remove the password and printing or copying restrictions from a PDF online for free. Enter the password once and get a PDF that opens freely.',
  },
  {
    to: '/pdf/to-images',
    group: 'PDF',
    runs: 'browser',
    title: 'PDF to Images',
    description: 'Save PDF pages as JPG or PNG images, right in your browser.',
    seoTitle: 'PDF to JPG & PNG: Convert PDF Pages to Images',
    seoDescription:
      'Convert PDF pages to JPG or PNG images online for free, at up to 300 DPI. Choose the pages you need. Runs in your browser: your PDF is never uploaded.',
  },
  {
    to: '/pdf/extract-text',
    group: 'PDF',
    runs: 'server',
    title: 'Extract Text from PDF',
    description: 'Get the text out of any PDF, including scanned documents.',
    seoTitle: 'Extract Text from PDF: Free PDF to Text',
    seoDescription:
      'Copy the text from any PDF online for free, including scanned PDFs with OCR. Upload a PDF and get its text page by page in seconds.',
  },
  {
    to: '/pdf/to-excel',
    group: 'PDF',
    runs: 'server',
    title: 'PDF to Excel',
    description: 'Convert the tables in a PDF, even a scanned one, into Excel.',
    seoTitle: 'PDF to Excel Converter: Tables to XLSX, Free',
    seoDescription:
      'Convert PDF tables to Excel online for free, including scanned PDFs with OCR. Keeps rows, columns, numbers and formatting. One sheet per page.',
  },
  {
    to: '/pdf/to-word',
    group: 'PDF',
    runs: 'server',
    title: 'PDF to Word',
    description: 'Convert a PDF, even a scanned one, into an editable Word document.',
    seoTitle: 'PDF to Word Converter: Editable DOCX, Free',
    seoDescription:
      'Convert PDF to Word online for free. Keeps paragraphs, headings, fonts, colours and tables, and reads scanned PDFs with OCR.',
  },
]

export function findTool(to: string): Tool {
  const tool = tools.find(t => t.to === to)
  if (!tool)
    throw new Error(`No tool for ${to}: add it to lib/tools.ts`)
  return tool
}
