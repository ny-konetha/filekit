// Every tool's page, in one plain list (no components), so the server can read
// it too: the sitemap is built from it. Icons are added in navigation.ts.

export const SITE_NAME = 'Filekit'
export const SITE_TAGLINE = 'Free Online Image & PDF Tools'
export const SITE_DESCRIPTION
  = 'Free online tools for your files: extract text from images and PDFs with OCR, convert images to PDF and more. Nothing to install: it all works in your browser.'

export type ToolGroup = 'Image' | 'PDF'

export interface Tool {
  to: string
  group: ToolGroup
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
    title: 'Extract Text from an Image',
    description: 'Pull text out of photos, screenshots and scans with OCR.',
    seoTitle: 'Image to Text Converter: Free Online OCR',
    seoDescription:
      'Extract text from photos, screenshots and scanned images online for free. Upload a JPG, PNG or WebP and copy the text in seconds. English and Chinese.',
  },
  {
    to: '/image/to-pdf',
    group: 'Image',
    title: 'Convert Images to PDF',
    description: 'Combine photos, scans or screenshots into a single PDF.',
    seoTitle: 'Image to PDF Converter: JPG & PNG to PDF',
    seoDescription:
      'Convert JPG, PNG and other images to PDF online for free. Combine several photos or scans into one PDF, in any order, at full image quality.',
  },
  {
    to: '/image/to-text-pdf',
    group: 'Image',
    title: 'Image to Text PDF',
    description: 'Read the text in images with OCR and save it as a clean PDF document.',
    seoTitle: 'Image to Text PDF: Scans to Searchable PDF',
    seoDescription:
      'Turn photos and scans into a PDF with real, selectable text. Keep the original layout, tables, font sizes and colours, or get clean paragraphs. Free.',
  },
  {
    to: '/image/to-excel',
    group: 'Image',
    title: 'Image to Excel',
    description: 'Turn a photo or screenshot of a table into an Excel spreadsheet.',
    seoTitle: 'Image to Excel: Convert Table Images to XLSX',
    seoDescription:
      'Convert photos, scans and screenshots of tables to Excel online for free. Rows, columns and numbers are kept, ready to edit and calculate.',
  },
  {
    to: '/pdf/extract-text',
    group: 'PDF',
    title: 'Extract Text from PDF',
    description: 'Get the text out of any PDF, including scanned documents.',
    seoTitle: 'Extract Text from PDF: Free PDF to Text',
    seoDescription:
      'Copy the text from any PDF online for free, including scanned PDFs with OCR. Upload a PDF and get its text page by page in seconds.',
  },
  {
    to: '/pdf/to-excel',
    group: 'PDF',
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
