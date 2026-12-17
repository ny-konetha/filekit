// Frequently asked questions shown under every tool, and given to search engines
// as FAQPage data. Each tool gets its own questions first, then the common ones
// (free? safe? how big? phone?), built from its entry in tools.ts.
// Keep the limits in step with the pages and the APIs.

import { findTool, SITE_NAME } from '@/lib/tools'

export interface Faq {
  question: string
  answer: string
}

interface ToolFaq {
  /** Answer to "How big can my files be?" */
  limits: string
  extra: Faq[]
}

const OCR_LANGUAGES
  = 'English and Chinese. Printed text gives the best results; neat handwriting is sometimes recognised, but expect mistakes.'

const toolFaqs: Record<string, ToolFaq> = {
  '/image/extract-text': {
    limits: 'One image at a time, up to 50 MB: PNG, JPEG, WebP, BMP or TIFF.',
    extra: [
      { question: 'Which languages can it read?', answer: OCR_LANGUAGES },
      {
        question: 'How do I get the best results?',
        answer: 'Use a sharp, well-lit image where the text is straight and fills most of the picture. Screenshots and scans work better than photos taken at an angle.',
      },
    ],
  },
  '/image/compress': {
    limits: 'Up to 50 images at a time, 50 MB each. JPG, PNG, WebP, HEIC (iPhone), GIF, BMP and AVIF all work.',
    extra: [
      {
        question: 'Will my images look worse?',
        answer: 'At the default 75% quality, most people can\'t tell the difference, and files are often 50–80% smaller. You see how much smaller each image is before you download it, and can choose a higher quality if you need to.',
      },
      {
        question: 'Why did my PNG barely shrink?',
        answer: 'PNG is lossless, so the quality setting doesn\'t apply to it. To make a PNG much smaller, save it as WebP (which keeps transparency) or JPG.',
      },
    ],
  },
  '/image/resize': {
    limits: 'Up to 50 images at a time, 50 MB each. JPG, PNG, WebP, HEIC (iPhone), GIF, BMP and AVIF all work.',
    extra: [
      {
        question: 'Can I resize many images at once?',
        answer: 'Yes. Add up to 50 images, choose the size once, and download them all together as a ZIP file.',
      },
      {
        question: 'Will my images be stretched?',
        answer: 'No. "Keep the aspect ratio" is on unless you switch it off, so images fit inside the size you set without being squashed or stretched.',
      },
    ],
  },
  '/image/crop': {
    limits: 'One image at a time, up to 50 MB. JPG, PNG, WebP, HEIC (iPhone), GIF, BMP and AVIF all work.',
    extra: [
      {
        question: 'How do I crop an image to a square?',
        answer: 'Choose "Square 1:1" under Shape. The box keeps that shape while you move and resize it, so you only choose which part to keep.',
      },
      {
        question: 'Can I crop to an exact size in pixels?',
        answer: 'Yes. Type the width and height under "Size in pixels". With a shape chosen, the other side follows automatically.',
      },
      {
        question: 'Does cropping lower the quality?',
        answer: 'The pixels you keep stay at full resolution, nothing is shrunk. JPG and WebP are saved again at high quality, and PNG is saved without any loss.',
      },
    ],
  },
  '/image/convert': {
    limits: 'Up to 50 images at a time, 50 MB each.',
    extra: [
      {
        question: 'Can I convert iPhone HEIC photos to JPG?',
        answer: 'Yes. Choose JPG and add your HEIC photos: they open everywhere afterwards, including on Windows and older phones.',
      },
      {
        question: 'Which format should I choose?',
        answer: 'JPG for photos that need to open anywhere, PNG for screenshots, logos and anything with transparency, and WebP for the smallest files on websites.',
      },
    ],
  },
  '/image/to-pdf': {
    limits: 'Up to 30 images per PDF, 50 MB in total.',
    extra: [
      {
        question: 'Can I change the order of the pages?',
        answer: 'Yes. Each image becomes one page, in the order shown. Use the arrows on each image to move it before you create the PDF.',
      },
      { question: 'Is the image quality reduced?', answer: 'No. Images are placed in the PDF at their full quality.' },
    ],
  },
  '/image/to-text-pdf': {
    limits: 'Up to 10 images per PDF, 50 MB in total.',
    extra: [
      {
        question: 'How is this different from Image to PDF?',
        answer: 'Image to PDF puts the pictures themselves in the PDF. This tool reads the text in your images and writes it into the PDF as real text that you can select, copy and search, in a much smaller file.',
      },
      { question: 'Which languages can it read?', answer: OCR_LANGUAGES },
    ],
  },
  '/image/to-excel': {
    limits: 'Up to 10 images at a time, 50 MB in total. Each image becomes its own sheet.',
    extra: [
      {
        question: 'Can I calculate with the numbers?',
        answer: 'Yes. Numbers, including ones with thousands separators, decimals and percentages, become real numbers in Excel, so formulas like SUM work straight away.',
      },
      {
        question: 'What if a number was read wrong?',
        answer: 'Text recognition can confuse similar characters on blurry images, such as 5 and S. Check important figures, and use a sharp, straight image for the best results.',
      },
    ],
  },
  '/image/to-word': {
    limits: 'Up to 10 images at a time, 50 MB in total. Each image becomes a page.',
    extra: [
      {
        question: 'Are pictures and logos copied too?',
        answer: 'No, only the text and tables. Headings, bold text, colours and alignment are kept, so the document is ready to edit.',
      },
      { question: 'Which languages can it read?', answer: OCR_LANGUAGES },
    ],
  },
  '/image/qr-code': {
    limits: 'A QR code holds up to about 2,900 letters or numbers at Low error correction. Shorter content makes a simpler code that scans more easily.',
    extra: [
      {
        question: 'Do the QR codes expire?',
        answer: 'No. The link, text or Wi-Fi details are stored in the code itself, not on our servers, so it keeps working forever and nobody can track who scans it. To change where it points, make a new code.',
      },
      {
        question: 'How do I share my Wi-Fi with a QR code?',
        answer: 'Choose Wi-Fi, enter the network name and password, and print or show the code. Guests point their phone camera at it and tap to join, without typing the password.',
      },
      {
        question: 'PNG or SVG?',
        answer: 'PNG works everywhere, from documents to social media. SVG stays perfectly sharp at any size, so it is best for print, like posters, menus and business cards.',
      },
    ],
  },
  '/pdf/merge': {
    limits: 'Up to 20 PDFs at a time, 50 MB in total.',
    extra: [
      {
        question: 'Can I choose the order?',
        answer: 'Yes. The PDFs are joined in the order shown; use the arrows on each file to move it.',
      },
      {
        question: 'Does merging change the quality?',
        answer: 'No. The pages are copied as they are, with the same text, images and quality.',
      },
    ],
  },
  '/pdf/split': {
    limits: 'One PDF at a time, up to 50 MB.',
    extra: [
      {
        question: 'How do I save only some pages?',
        answer: 'Choose "Extract pages" and type the pages you want, like 1-3, 7. They are saved together as one new PDF.',
      },
      {
        question: 'What do I get back?',
        answer: 'With "Every page" or "By page ranges", a ZIP file with one PDF per page or range. With "Extract pages", a single PDF.',
      },
    ],
  },
  '/pdf/organize': {
    limits: 'PDFs up to 200 MB and 500 pages.',
    extra: [
      {
        question: 'Can I undo a change?',
        answer: 'Yes. Nothing is changed until you save, and "Undo all changes" brings back the pages as they were. Your original file is never modified.',
      },
      {
        question: 'Why can\'t I edit my PDF?',
        answer: 'PDFs with a password or editing restrictions can\'t be changed. Remove the password with Unlock PDF first, then try again.',
      },
    ],
  },
  '/pdf/rotate': {
    limits: 'PDFs up to 200 MB and 500 pages.',
    extra: [
      {
        question: 'Can I rotate only some pages?',
        answer: 'Yes. Select the pages you want and rotate them, or rotate a single page with its own button.',
      },
      {
        question: 'Is the rotation saved for good?',
        answer: 'Yes. The new PDF opens the right way up in every PDF reader, and the pages keep their quality: nothing is converted or re-compressed.',
      },
    ],
  },
  '/pdf/delete-pages': {
    limits: 'PDFs up to 200 MB and 500 pages.',
    extra: [
      {
        question: 'Can I delete several pages at once?',
        answer: 'Yes. Select all the pages you want to remove, then delete them together.',
      },
      {
        question: 'Does deleting pages change the rest of the PDF?',
        answer: 'No. The pages you keep stay exactly as they were, with the same quality.',
      },
    ],
  },
  '/pdf/page-numbers': {
    limits: 'PDFs up to 200 MB.',
    extra: [
      {
        question: 'Can I leave the cover page without a number?',
        answer: 'Yes. Choose "Skip the first page", or "Choose pages" to number only some pages, for example 3- for page 3 to the end. Use "Start at" to choose the first number.',
      },
      {
        question: 'Can the numbers be removed or changed later?',
        answer: 'The numbers become part of the pages, like the rest of the text. Keep your original PDF if you might want a different style later: it is never changed.',
      },
    ],
  },
  '/pdf/edit': {
    limits: 'PDFs up to 200 MB. Pictures up to 20 MB.',
    extra: [
      {
        question: 'Can I change the text that is already in the PDF?',
        answer: 'Not directly. Cover the old words with white-out, then add your new text on top. On a white page the result looks like the text was changed.',
      },
      {
        question: 'Does white-out remove the text underneath?',
        answer: 'No. It hides it on the page, but the text is still in the file and can be copied or found by searching. Don\'t use white-out to hide private information.',
      },
      {
        question: 'Which languages can I type?',
        answer: 'Text can use English letters, numbers and common symbols, in a sans-serif, serif or typewriter font. Characters from other languages, such as Thai or Chinese, can\'t be added as text yet.',
      },
      {
        question: 'Can I add text on every page at once?',
        answer: 'Yes. Select the text, or anything else you placed, and choose Copy to all pages. It\'s added at the same spot on each page.',
      },
    ],
  },
  '/pdf/sign': {
    limits: 'PDFs up to 200 MB. Signature photos up to 20 MB.',
    extra: [
      {
        question: 'Is my signature saved anywhere?',
        answer: 'No. Your signature is made in your browser and is gone when you close or reload the page. It is never uploaded or stored by us.',
      },
      {
        question: 'Is a signature added this way legally valid?',
        answer: 'In many countries an electronic signature like this is accepted for everyday agreements, but the rules depend on the country and the type of document. Some documents need a certified digital signature or a signature on paper, so check with the person asking you to sign if you are unsure.',
      },
      {
        question: 'Is this the same as a digital signature with a certificate?',
        answer: 'No. This adds an image of your signature to the pages. A certificate-based digital signature also locks the file against changes and needs an ID issued to you. If your PDF already has one, signing it here will make that signature show as no longer valid.',
      },
      {
        question: 'Can I use a photo of my signature?',
        answer: 'Yes. Sign a white sheet of paper with a dark pen, take a photo, and choose Upload. The paper is made transparent so only the ink appears on the page.',
      },
    ],
  },
  '/pdf/watermark': {
    limits: 'PDFs up to 200 MB. Watermark images (PNG or JPG) up to 10 MB.',
    extra: [
      {
        question: 'Can I use my logo as a watermark?',
        answer: 'Yes. Choose Image and pick a PNG or JPG. A PNG with a transparent background looks best, and you can make it as see-through as you like.',
      },
      {
        question: 'Can the watermark be removed?',
        answer: 'The watermark becomes part of the pages, so it can\'t be switched off in a PDF reader. Someone with PDF editing software could still remove it, so for sensitive documents add a password with Protect PDF as well.',
      },
      {
        question: 'Can I write the watermark in another language?',
        answer: 'Text watermarks use English letters, numbers and common symbols. For other languages, save your text as an image and use an image watermark.',
      },
    ],
  },
  '/pdf/compress': {
    limits: 'One PDF at a time, up to 50 MB.',
    extra: [
      {
        question: 'How much smaller will my PDF be?',
        answer: 'It depends on what is in it. PDFs with photos or scans often shrink by 50–90%. PDFs that are mostly text are already small, and shrink less.',
      },
      {
        question: 'Which compression level should I choose?',
        answer: 'Recommended keeps images sharp on screen and for printing. Strong gives the smallest file, for email and the web. Lossless keeps the exact quality and only removes waste.',
      },
    ],
  },
  '/pdf/protect': {
    limits: 'One PDF at a time, up to 50 MB.',
    extra: [
      {
        question: 'How secure is the password protection?',
        answer: 'The PDF is encrypted with AES-256, the strongest encryption PDFs support. Without the password, the contents can\'t be read.',
      },
      {
        question: 'What if I forget the password?',
        answer: 'It can\'t be recovered: we don\'t keep your password or your file. Keep the password somewhere safe, such as a password manager.',
      },
    ],
  },
  '/pdf/unlock': {
    limits: 'One PDF at a time, up to 50 MB.',
    extra: [
      {
        question: 'Can it unlock a PDF without the password?',
        answer: 'If the PDF opens without a password but blocks printing, copying or editing, yes: those restrictions can be removed without one. If it needs a password to open, you have to enter it.',
      },
      {
        question: 'Am I allowed to unlock a PDF?',
        answer: 'Only unlock PDFs that are yours, or that you have permission to change.',
      },
    ],
  },
  '/pdf/to-images': {
    limits: 'PDFs up to 200 MB, and up to 100 pages per conversion.',
    extra: [
      {
        question: 'JPG or PNG?',
        answer: 'JPG makes smaller files and suits scans and photos. PNG is lossless, best for text and drawings, but larger.',
      },
      {
        question: 'Which resolution should I choose?',
        answer: 'Standard (150 DPI) is clear on screen. Choose High (300 DPI) for printing or zooming in, and Low (72 DPI) for thumbnails.',
      },
    ],
  },
  '/pdf/extract-text': {
    limits: 'One PDF at a time, up to 50 MB. Scanned PDFs are read with text recognition, up to 10 pages.',
    extra: [
      {
        question: 'Does it work on scanned PDFs?',
        answer: 'Yes. If the PDF has no text of its own, the pages are read with text recognition (OCR) in English and Chinese.',
      },
      {
        question: 'Why is some text in the wrong order?',
        answer: 'Text is read from top to bottom. Pages with several columns or text boxes can come out in a different order than you read them.',
      },
    ],
  },
  '/pdf/to-excel': {
    limits: 'One PDF at a time, up to 50 MB and 10 pages. Each page becomes its own sheet.',
    extra: [
      {
        question: 'Does it work on scanned PDFs?',
        answer: 'Yes. Pages are read with text recognition (OCR), so scanned and photographed tables work too.',
      },
      {
        question: 'Can I calculate with the numbers?',
        answer: 'Yes. Numbers become real numbers in Excel, so formulas like SUM work straight away.',
      },
    ],
  },
  '/pdf/to-word': {
    limits: 'One PDF at a time, up to 50 MB and 50 pages. Scanned pages are read with text recognition, up to 10 per PDF.',
    extra: [
      {
        question: 'Will the Word document look exactly like the PDF?',
        answer: 'Close, but not identical. Paragraphs, headings, fonts, bold and italic text, colours and tables are kept, so it\'s ready to edit. Pictures and drawings are not copied.',
      },
      {
        question: 'Does it work on scanned PDFs?',
        answer: 'Yes. Scanned pages are read with text recognition (OCR) in English and Chinese.',
      },
    ],
  },
}

/** The questions and answers for a tool's page. */
export function toolFaq(path: string): Faq[] {
  const tool = findTool(path)
  const faq = toolFaqs[path]
  if (!faq)
    throw new Error(`No FAQ for ${path}: add it to lib/faq.ts`)

  const common: Faq[] = [
    {
      question: `Is ${tool.title} free?`,
      answer: tool.runs === 'browser'
        ? `Yes. ${tool.title} is free, with no sign-up, no watermarks and no limit on how often you use it.`
        : `Yes. ${tool.title} is free, with no sign-up and no watermarks. To keep it fast for everyone, there is a limit on how many files one person can convert per minute.`,
    },
    tool.runs === 'browser'
      ? {
          question: 'Are my files uploaded?',
          answer: `No. ${tool.title} works entirely in your browser: your files are processed on your own device and never leave it.`,
        }
      : {
          question: 'Are my files safe?',
          answer: `Your files are sent over an encrypted connection, processed on ${SITE_NAME}'s servers, and deleted as soon as the result is ready. Nobody looks at them, and they are never used for anything else. The Privacy Policy has the details.`,
        },
    { question: 'How big can my files be?', answer: faq.limits },
    {
      question: 'Does it work on my phone?',
      answer: 'Yes. It works in any modern browser on phones, tablets and computers, including iPhone, Android, Windows and Mac. There is nothing to install.',
    },
  ]
  return [...faq.extra, ...common]
}
