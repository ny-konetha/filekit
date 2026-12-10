// Every tool's page, in one plain list (no components), so the server can read
// it too: the sitemap is built from it. Icons are added in navigation.ts.

export const SITE_NAME = 'Filekit'
export const SITE_TAGLINE = 'Free Online Image & PDF Tools'
export const SITE_DESCRIPTION
  = 'Free online tools for your files: extract text from images and PDFs with OCR, compress, resize and convert images, merge, split and compress PDFs and more. Nothing to install: it all works in your browser.'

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
]

export function findTool(to: string): Tool {
  const tool = tools.find(t => t.to === to)
  if (!tool)
    throw new Error(`No tool for ${to}: add it to lib/tools.ts`)
  return tool
}
