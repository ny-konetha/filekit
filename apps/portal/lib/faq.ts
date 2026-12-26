// Frequently asked questions shown under every tool, and given to search engines
// as FAQPage data. Each tool gets its own questions first, then the common ones
// (free? safe? how big? phone?), built from its entry in tools.ts.
// Keep the limits in step with the pages and the APIs.

import { msg, t } from '@/lib/i18n'
import { findTool, SITE_NAME } from '@/lib/tools'

export interface Faq {
  question: string
  answer: string
  /** Link to the Privacy Policy after the answer */
  privacy?: boolean
}

interface ToolFaq {
  /** Answer to "How big can my files be?" */
  limits: string
  extra: Faq[]
}

// In the tools that can read Khmer too
const OCR_LANGUAGES_KHMER
  = msg('English, Chinese and Khmer. The language is found automatically; if it is wrong, choose it under "Language of the text". English words and numbers in Khmer text are read too, but not Khmer and Chinese in the same image. Printed text gives the best results; handwriting and decorative fonts are often read wrong.')

const OCR_LANGUAGES_PDF
  = msg('English, Chinese and Khmer, found automatically for each page. English words and numbers in Khmer text are read too. Printed text gives the best results; handwriting and decorative fonts are often read wrong.')

const toolFaqs: Record<string, ToolFaq> = {
  '/image/extract-text': {
    limits: msg('One image at a time, up to 50 MB: PNG, JPEG, WebP, BMP or TIFF.'),
    extra: [
      { question: msg('Which languages can it read?'), answer: OCR_LANGUAGES_KHMER },
      {
        question: msg('How do I get the best results?'),
        answer: msg('Use a sharp, well-lit image where the text is straight and fills most of the picture. Screenshots and scans work better than photos taken at an angle.'),
      },
    ],
  },
  '/image/compress': {
    limits: msg('Up to 50 images at a time, 50 MB each. JPG, PNG, WebP, HEIC (iPhone), GIF, BMP and AVIF all work.'),
    extra: [
      {
        question: msg('Will my images look worse?'),
        answer: msg('At the default 75% quality, most people can\'t tell the difference, and files are often 50–80% smaller. You see how much smaller each image is before you download it, and can choose a higher quality if you need to.'),
      },
      {
        question: msg('Why did my PNG barely shrink?'),
        answer: msg('PNG is lossless, so the quality setting doesn\'t apply to it. To make a PNG much smaller, save it as WebP (which keeps transparency) or JPG.'),
      },
    ],
  },
  '/image/resize': {
    limits: msg('Up to 50 images at a time, 50 MB each. JPG, PNG, WebP, HEIC (iPhone), GIF, BMP and AVIF all work.'),
    extra: [
      {
        question: msg('Can I resize many images at once?'),
        answer: msg('Yes. Add up to 50 images, choose the size once, and download them all together as a ZIP file.'),
      },
      {
        question: msg('Will my images be stretched?'),
        answer: msg('No. "Keep the aspect ratio" is on unless you switch it off, so images fit inside the size you set without being squashed or stretched.'),
      },
    ],
  },
  '/image/remove-background': {
    limits: msg('One image at a time, up to 50 MB: JPG, PNG, WebP, HEIC (iPhone), GIF, BMP or AVIF. The result keeps the size of your photo, up to 16 megapixels; larger ones are reduced to that.'),
    extra: [
      {
        question: msg('Which photos work best?'),
        answer: msg('Photos with one clear subject, such as a person, an animal, a car or a product, that stands out from what\'s behind it. Busy scenes, close-ups that fill the whole photo, and see-through things like glass are harder, so check the edges before you use the result.'),
      },
      {
        question: msg('How do I get a transparent background?'),
        answer: msg('Keep "Transparent" selected and download the image. It is saved as a PNG, because JPG files can\'t be transparent. The grey and white squares only show where the image is see-through: they are not in the file.'),
      },
      {
        question: msg('Can I put the photo on a white background?'),
        answer: msg('Yes. Choose "White", or "Colour" to pick any colour, and download the image as a JPG. You can switch as often as you like without sending the photo again.'),
      },
    ],
  },
  '/image/crop': {
    limits: msg('One image at a time, up to 50 MB. JPG, PNG, WebP, HEIC (iPhone), GIF, BMP and AVIF all work.'),
    extra: [
      {
        question: msg('How do I crop an image to a square?'),
        answer: msg('Choose "Square 1:1" under Shape. The box keeps that shape while you move and resize it, so you only choose which part to keep.'),
      },
      {
        question: msg('Can I crop to an exact size in pixels?'),
        answer: msg('Yes. Type the width and height under "Size in pixels". With a shape chosen, the other side follows automatically.'),
      },
      {
        question: msg('Does cropping lower the quality?'),
        answer: msg('The pixels you keep stay at full resolution, nothing is shrunk. JPG and WebP are saved again at high quality, and PNG is saved without any loss.'),
      },
    ],
  },
  '/image/convert': {
    limits: msg('Up to 50 images at a time, 50 MB each.'),
    extra: [
      {
        question: msg('Can I convert iPhone HEIC photos to JPG?'),
        answer: msg('Yes. Choose JPG and add your HEIC photos: they open everywhere afterwards, including on Windows and older phones.'),
      },
      {
        question: msg('Which format should I choose?'),
        answer: msg('JPG for photos that need to open anywhere, PNG for screenshots, logos and anything with transparency, and WebP for the smallest files on websites.'),
      },
    ],
  },
  '/image/heic-to-jpg': {
    limits: msg('Up to 50 images at a time, 50 MB each.'),
    extra: [
      {
        question: msg('What is a HEIC file?'),
        answer: msg('HEIC is the format iPhones save photos in, and some Android phones too, such as Samsung Galaxy phones with High efficiency pictures turned on. It keeps photos small, but Windows, many websites and older devices can\'t open it. JPG opens everywhere.'),
      },
      {
        question: msg('Will my photos lose quality?'),
        answer: msg('Not visibly. At quality 90 you won\'t see a difference. The JPGs are usually larger than the HEIC files, because JPG compresses less efficiently.'),
      },
      {
        question: msg('Is the location removed from my photos?'),
        answer: msg('Yes. Converting removes the hidden details stored with a photo, such as where it was taken and which camera took it. The picture itself stays the same.'),
      },
      {
        question: msg('How do I stop my phone from saving HEIC photos?'),
        answer: msg('On an iPhone, go to Settings › Camera › Formats and choose Most Compatible. On a Samsung Galaxy phone, turn off High efficiency pictures in the Camera app\'s settings. New photos are then saved as JPG; photos you already have stay HEIC.'),
      },
    ],
  },
  '/image/passport-photo': {
    limits: msg('One photo at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('Will my photo be accepted?'),
        answer: msg('The tool makes your photo the official size, with your head the right size. It doesn\'t change the background, because edited photos are rejected: the wall behind you must already be plain and light. Officials also check your expression, the lighting, glasses and how recent the photo is, so read your country\'s official rules before you apply.'),
      },
      {
        question: msg('What kind of photo should I start with?'),
        answer: msg('Stand in front of a plain white or off-white wall in even light, with no shadows behind you. Look straight at the camera with a neutral expression, and have someone take the photo from about 1.5 m (5 ft) away, with your head, shoulders and some space above you in it.'),
      },
      {
        question: msg('Can I take my own passport photo at home?'),
        answer: msg('Yes, with a phone. Have someone else take it, though: selfies are usually rejected, because the camera is too close and makes the face look distorted. Use a plain white or off-white wall, light from the front and no shadows behind you.'),
      },
      {
        question: msg('Why doesn\'t it change the background?'),
        answer: msg('Because edited photos are rejected. The US and Australia don\'t accept photos whose background, or anything else, has been changed, so the tool only crops and scales your photo. Take it against a plain light wall and it will be fine as it is.'),
      },
      {
        question: msg('How do I print my passport photo?'),
        answer: msg('Download the print sheet and order it from a pharmacy or photo lab, most of which take uploads online: choose a 4 × 6 in print (10 × 15 cm in Australia) on photo paper, at full size with no cropping. Then cut along the grey lines. A lab print is the most reliable; check your country\'s rules before printing at home.'),
      },
      {
        question: msg('Why are there only 2 photos on the US print sheet?'),
        answer: msg('Two rows of 2-inch photos would fill the whole 4-inch height of the print, and labs trim a little off the edges, which could make the outer photos too small. With a white margin, 2 fit safely, and a US application needs only one.'),
      },
      {
        question: msg('Can I use it for a Canadian or UK passport?'),
        answer: msg('No. Canada requires photos taken by a commercial photographer, and the UK doesn\'t accept digital photos that have been cropped or edited. Follow those countries\' own instructions instead.'),
      },
      {
        question: msg('Is my photo uploaded?'),
        answer: msg('Only a reduced copy, to find your face and the top of your head; it\'s deleted straight away. The passport photo itself is made in your browser, from your full-size photo.'),
      },
    ],
  },
  '/image/us-passport-photo': {
    limits: msg('One photo at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('What size is a US passport photo?'),
        answer: msg('2 × 2 inches (51 × 51 mm). Your head, from the bottom of the chin to the top of the hair, must be 1 to 1 3/8 inches (25–35 mm), with your eyes 1 1/8 to 1 3/8 inches from the bottom of the photo. The tool sets this for you.'),
      },
      {
        question: msg('Can I use it for an online passport renewal?'),
        answer: msg('Yes. Download the photo, a square JPG at the official size, and upload it in your online renewal. The State Department checks it there, so make sure the background is plain and there are no shadows on your face.'),
      },
      {
        question: msg('Can I wear glasses in a US passport photo?'),
        answer: msg('No. Glasses aren\'t allowed in US passport photos, unless you can\'t take them off for medical reasons and include a signed statement from your doctor.'),
      },
      {
        question: msg('Can I take my own passport photo at home?'),
        answer: msg('Yes, with a phone. Have someone else take it, though: selfies are usually rejected, because the camera is too close and makes the face look distorted. Use a plain white or off-white wall, light from the front and no shadows behind you.'),
      },
      {
        question: msg('How do I print my passport photo?'),
        answer: msg('Download the print sheet and order it from a pharmacy or photo lab, most of which take uploads online: choose a 4 × 6 in print (10 × 15 cm in Australia) on photo paper, at full size with no cropping. Then cut along the grey lines. A lab print is the most reliable; check your country\'s rules before printing at home.'),
      },
      {
        question: msg('Why are there only 2 photos on the US print sheet?'),
        answer: msg('Two rows of 2-inch photos would fill the whole 4-inch height of the print, and labs trim a little off the edges, which could make the outer photos too small. With a white margin, 2 fit safely, and a US application needs only one.'),
      },
    ],
  },
  '/image/australian-passport-photo': {
    limits: msg('One photo at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('What size is an Australian passport photo?'),
        answer: msg('35–40 mm wide and 45–50 mm high, with the face 32–36 mm from the chin to the top of the head. The tool makes the most common size, 35 × 45 mm, with your face in the middle of that range.'),
      },
      {
        question: msg('How many photos do I need for an Australian passport?'),
        answer: msg('Usually two identical photos. The print sheet has 6 copies of the same photo on one 10 × 15 cm print, so you\'ll have spares. If you need a guarantor, they sign the back of one of them.'),
      },
      {
        question: msg('Can I take my own passport photo at home?'),
        answer: msg('Yes, with a phone. Have someone else take it, though: selfies are usually rejected, because the camera is too close and makes the face look distorted. Use a plain white or off-white wall, light from the front and no shadows behind you.'),
      },
      {
        question: msg('How do I print my passport photo?'),
        answer: msg('Download the print sheet and order it from a pharmacy or photo lab, most of which take uploads online: choose a 4 × 6 in print (10 × 15 cm in Australia) on photo paper, at full size with no cropping. Then cut along the grey lines. A lab print is the most reliable; check your country\'s rules before printing at home.'),
      },
      {
        question: msg('Why doesn\'t it change the background?'),
        answer: msg('Because edited photos are rejected. The US and Australia don\'t accept photos whose background, or anything else, has been changed, so the tool only crops and scales your photo. Take it against a plain light wall and it will be fine as it is.'),
      },
    ],
  },
  '/image/to-pdf': {
    limits: msg('Up to 30 images per PDF, 50 MB in total.'),
    extra: [
      {
        question: msg('Can I change the order of the pages?'),
        answer: msg('Yes. Each image becomes one page, in the order shown. Use the arrows on each image to move it before you create the PDF.'),
      },
      { question: msg('Is the image quality reduced?'), answer: msg('No. Images are placed in the PDF at their full quality.') },
    ],
  },
  '/image/jpg-to-pdf': {
    limits: msg('Up to 30 images per PDF, 50 MB in total: JPG, PNG, WebP, BMP, TIFF or GIF.'),
    extra: [
      {
        question: msg('Is the photo quality reduced?'),
        answer: msg('No. JPG photos go into the PDF exactly as they are, without being compressed again, so they stay just as sharp.'),
      },
      {
        question: msg('Can I change the order of the pages?'),
        answer: msg('Yes. Each image becomes one page, in the order shown. Use the arrows on each image to move it before you create the PDF.'),
      },
      {
        question: msg('How do I turn iPhone photos (HEIC) into a PDF?'),
        answer: msg('Turn them into JPGs first with HEIC to JPG, which works right in your browser, then add the JPGs here.'),
      },
      {
        question: msg('How do I make the PDF smaller?'),
        answer: msg('Photos make large PDFs. If yours is too big to email or upload, make it smaller with Compress PDF.'),
      },
    ],
  },
  '/image/to-text-pdf': {
    limits: msg('Up to 10 images per PDF, 50 MB in total.'),
    extra: [
      {
        question: msg('How is this different from Image to PDF?'),
        answer: msg('Image to PDF puts the pictures themselves in the PDF. This tool reads the text in your images and writes it into the PDF as real text that you can select, copy and search, in a much smaller file.'),
      },
      {
        question: msg('Which languages can it read?'),
        answer: OCR_LANGUAGES_KHMER,
      },
    ],
  },
  '/image/to-excel': {
    limits: msg('Up to 10 images at a time, 50 MB in total. Each image becomes its own sheet, or all go on one sheet.'),
    extra: [
      {
        question: msg('Can I calculate with the numbers?'),
        answer: msg('Yes. Numbers, including ones with thousands separators, decimals and percentages, become real numbers in Excel, so formulas like SUM work straight away.'),
      },
      {
        question: msg('What if a number was read wrong?'),
        answer: msg('Text recognition can confuse similar characters on blurry images, such as 5 and S. Check important figures, and use a sharp, straight image for the best results.'),
      },
      {
        question: msg('Can I convert a receipt to Excel?'),
        answer: msg('Yes. Each line of the receipt becomes a row, with the item in one column and the price in the next. Prices become real numbers, so you can add them up. Take the photo straight on, with the whole receipt in the picture.'),
      },
      {
        question: msg('My table is spread over several screenshots. Can I combine them?'),
        answer: msg('Yes. Add the screenshots in order and choose "All images on one sheet". Their rows follow each other in one table, and column headings that repeat in each screenshot are kept only once.'),
      },
      {
        question: msg('Can I open the result in Google Sheets?'),
        answer: msg('Yes. Upload the XLSX file to Google Drive and open it with Google Sheets. It also opens in LibreOffice and in Excel on phones.'),
      },
      { question: msg('Which languages can it read?'), answer: OCR_LANGUAGES_KHMER },
    ],
  },
  '/pdf/bank-statement-to-excel': {
    limits: msg('Up to 10 statements at a time, with 10 pages and 50 MB in total. All pages go on one sheet, or each on its own.'),
    extra: [
      {
        question: msg('My statement has a password. What can I do?'),
        answer: msg('Many banks protect statements with a password, such as your date of birth or part of your account number. If you know it, remove it first with Unlock PDF, then convert the unlocked file.'),
      },
      {
        question: msg('Does it work with my bank?'),
        answer: msg('It reads the layout of each page rather than knowing particular banks, so it works with most statements that list transactions in rows and columns. Unusual layouts may need some tidying, so check the result.'),
      },
      {
        question: msg('How are debits, credits and negative amounts shown?'),
        answer: msg('Each column stays as on your statement. Amounts with a minus sign or in brackets become negative numbers, amounts marked CR are positive and those marked DR negative, and they still look the same as on the statement.'),
      },
      {
        question: msg('My statement has several pages. Can I get one list?'),
        answer: msg('Yes. Leave "All pages on one sheet" chosen: the transactions from every page follow each other in the same columns, and the account details and column headings that repeat on each page are kept only once.'),
      },
      {
        question: msg('Can I convert several statements into one Excel file?'),
        answer: msg('Yes. Add up to 10 statements, for example one for each month, oldest first. With "All pages on one sheet" their transactions follow each other in one list; with "One sheet for each page" each sheet is named after its statement, like "statement-january p1".'),
      },
      {
        question: msg('Can I convert a photo or screenshot of my statement?'),
        answer: msg('Yes, with Image to Excel, which reads photos and screenshots the same way.'),
      },
    ],
  },
  '/image/to-word': {
    limits: msg('Up to 10 images at a time, 50 MB in total. Each image becomes a page.'),
    extra: [
      {
        question: msg('Are pictures and logos copied too?'),
        answer: msg('No, only the text and tables. Headings, bold text, colours and alignment are kept, so the document is ready to edit.'),
      },
      { question: msg('Which languages can it read?'), answer: OCR_LANGUAGES_KHMER },
    ],
  },
  '/image/qr-code': {
    limits: msg('A QR code holds up to about 2,900 letters or numbers at Low error correction. Shorter content makes a simpler code that scans more easily.'),
    extra: [
      {
        question: msg('Do the QR codes expire?'),
        answer: msg('No. The link, text or Wi-Fi details are stored in the code itself, not on our servers, so it keeps working forever and nobody can track who scans it. To change where it points, make a new code.'),
      },
      {
        question: msg('How do I share my Wi-Fi with a QR code?'),
        answer: msg('Choose Wi-Fi, enter the network name and password, and print or show the code. Guests point their phone camera at it and tap to join, without typing the password.'),
      },
      {
        question: msg('PNG or SVG?'),
        answer: msg('PNG works everywhere, from documents to social media. SVG stays perfectly sharp at any size, so it is best for print, like posters, menus and business cards.'),
      },
    ],
  },
  '/pdf/merge': {
    limits: msg('Up to 20 PDFs at a time, 50 MB in total.'),
    extra: [
      {
        question: msg('Can I choose the order?'),
        answer: msg('Yes. The PDFs are joined in the order shown; use the arrows on each file to move it.'),
      },
      {
        question: msg('Does merging change the quality?'),
        answer: msg('No. The pages are copied as they are, with the same text, images and quality.'),
      },
    ],
  },
  '/pdf/split': {
    limits: msg('One PDF at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('How do I save only some pages?'),
        answer: msg('Choose "Extract pages" and type the pages you want, like 1-3, 7. They are saved together as one new PDF.'),
      },
      {
        question: msg('What do I get back?'),
        answer: msg('With "Every page" or "By page ranges", a ZIP file with one PDF per page or range. With "Extract pages", a single PDF.'),
      },
    ],
  },
  '/pdf/organize': {
    limits: msg('PDFs up to 200 MB and 500 pages.'),
    extra: [
      {
        question: msg('Can I undo a change?'),
        answer: msg('Yes. Nothing is changed until you save, and "Undo all changes" brings back the pages as they were. Your original file is never modified.'),
      },
      {
        question: msg('Why can\'t I edit my PDF?'),
        answer: msg('PDFs with a password or editing restrictions can\'t be changed. Remove the password with Unlock PDF first, then try again.'),
      },
    ],
  },
  '/pdf/rotate': {
    limits: msg('PDFs up to 200 MB and 500 pages.'),
    extra: [
      {
        question: msg('Can I rotate only some pages?'),
        answer: msg('Yes. Select the pages you want and rotate them, or rotate a single page with its own button.'),
      },
      {
        question: msg('Is the rotation saved for good?'),
        answer: msg('Yes. The new PDF opens the right way up in every PDF reader, and the pages keep their quality: nothing is converted or re-compressed.'),
      },
    ],
  },
  '/pdf/delete-pages': {
    limits: msg('PDFs up to 200 MB and 500 pages.'),
    extra: [
      {
        question: msg('Can I delete several pages at once?'),
        answer: msg('Yes. Select all the pages you want to remove, then delete them together.'),
      },
      {
        question: msg('Does deleting pages change the rest of the PDF?'),
        answer: msg('No. The pages you keep stay exactly as they were, with the same quality.'),
      },
    ],
  },
  '/pdf/page-numbers': {
    limits: msg('PDFs up to 200 MB.'),
    extra: [
      {
        question: msg('Can I leave the cover page without a number?'),
        answer: msg('Yes. Choose "Skip the first page", or "Choose pages" to number only some pages, for example 3- for page 3 to the end. Use "Start at" to choose the first number.'),
      },
      {
        question: msg('Can the numbers be removed or changed later?'),
        answer: msg('The numbers become part of the pages, like the rest of the text. Keep your original PDF if you might want a different style later: it is never changed.'),
      },
    ],
  },
  '/pdf/redact': {
    limits: msg('PDFs up to 200 MB.'),
    extra: [
      {
        question: msg('Is the text under the black boxes really removed?'),
        answer: msg('Yes. Every page with a box is replaced by a picture of the page with the boxes painted in, so there is no text underneath to copy, search or uncover. The new file also leaves out the old title, author, bookmarks and attachments.'),
      },
      {
        question: msg('Why can\'t I select text on a redacted page?'),
        answer: msg('Because that page is now a picture, which is what makes the removal certain. Pages without boxes normally keep their text and quality.'),
      },
      {
        question: msg('Can I black out a name on every page at once?'),
        answer: msg('Yes. Type it under "Find and mark text" and every match gets a box. Look through the pages before you save: text inside pictures and scans can\'t be found this way, and needs a box drawn by hand.'),
      },
      {
        question: msg('Can I undo a redaction?'),
        answer: msg('Not in the saved PDF: the content is gone from it. Your original file isn\'t changed, so keep it if you may need it, and make sure the redacted copy is the one you share.'),
      },
    ],
  },
  '/pdf/edit': {
    limits: msg('PDFs up to 200 MB. Pictures up to 20 MB.'),
    extra: [
      {
        question: msg('Can I change the text that is already in the PDF?'),
        answer: msg('Not directly. Cover the old words with white-out, then add your new text on top. On a white page the result looks like the text was changed.'),
      },
      {
        question: msg('Does white-out remove the text underneath?'),
        answer: msg('No. It hides it on the page, but the text is still in the file and can be copied or found by searching. To hide private information, use Redact PDF instead.'),
      },
      {
        question: msg('Which languages can I type?'),
        answer: msg('Text can use English letters, numbers and common symbols, in a sans-serif, serif or typewriter font. Characters from other languages, such as Thai or Chinese, can\'t be added as text yet.'),
      },
      {
        question: msg('Can I add text on every page at once?'),
        answer: msg('Yes. Select the text, or anything else you placed, and choose Copy to all pages. It\'s added at the same spot on each page.'),
      },
    ],
  },
  '/pdf/sign': {
    limits: msg('PDFs up to 200 MB. Signature photos up to 20 MB.'),
    extra: [
      {
        question: msg('Is my signature saved anywhere?'),
        answer: msg('No. Your signature is made in your browser and is gone when you close or reload the page. It is never uploaded or stored by us.'),
      },
      {
        question: msg('Is a signature added this way legally valid?'),
        answer: msg('In many countries an electronic signature like this is accepted for everyday agreements, but the rules depend on the country and the type of document. Some documents need a certified digital signature or a signature on paper, so check with the person asking you to sign if you are unsure.'),
      },
      {
        question: msg('Is this the same as a digital signature with a certificate?'),
        answer: msg('No. This adds an image of your signature to the pages. A certificate-based digital signature also locks the file against changes and needs an ID issued to you. If your PDF already has one, signing it here will make that signature show as no longer valid.'),
      },
      {
        question: msg('Can I use a photo of my signature?'),
        answer: msg('Yes. Sign a white sheet of paper with a dark pen, take a photo, and choose Upload. The paper is made transparent so only the ink appears on the page.'),
      },
    ],
  },
  '/pdf/watermark': {
    limits: msg('PDFs up to 200 MB. Watermark images (PNG or JPG) up to 10 MB.'),
    extra: [
      {
        question: msg('Can I use my logo as a watermark?'),
        answer: msg('Yes. Choose Image and pick a PNG or JPG. A PNG with a transparent background looks best, and you can make it as see-through as you like.'),
      },
      {
        question: msg('Can the watermark be removed?'),
        answer: msg('The watermark becomes part of the pages, so it can\'t be switched off in a PDF reader. Someone with PDF editing software could still remove it, so for sensitive documents add a password with Protect PDF as well.'),
      },
      {
        question: msg('Can I write the watermark in another language?'),
        answer: msg('Text watermarks use English letters, numbers and common symbols. For other languages, save your text as an image and use an image watermark.'),
      },
    ],
  },
  '/pdf/compress': {
    limits: msg('One PDF at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('How much smaller will my PDF be?'),
        answer: msg('It depends on what is in it. PDFs with photos or scans often shrink by 50–90%. PDFs that are mostly text are already small, and shrink less.'),
      },
      {
        question: msg('Which compression level should I choose?'),
        answer: msg('Recommended keeps images sharp on screen and for printing. Strong gives the smallest file, for email and the web. Lossless keeps the exact quality and only removes waste.'),
      },
      {
        question: msg('Can I compress to a specific size, like 100 KB?'),
        answer: msg('Yes. Choose "Specific size" and pick the largest size the upload form or email allows. Images are reduced only as much as needed to fit.'),
      },
    ],
  },
  '/pdf/compress-to-size': {
    limits: msg('One PDF at a time, up to 50 MB. You can aim for any size from 10 KB to 50 MB.'),
    extra: [
      {
        question: msg('Can every PDF reach 100 KB?'),
        answer: msg('No. Text, fonts and drawings can\'t be shrunk much, and scans can only be reduced so far before small text gets hard to read. 100 KB suits one or two scanned pages, or a PDF that is mostly text. If your size can\'t be reached, you get the smallest version possible, and the page tells you.'),
      },
      {
        question: msg('Will the quality get worse?'),
        answer: msg('Only as much as needed. Images are reduced step by step until the PDF fits, so a roomier size keeps more quality. Text stays sharp and selectable.'),
      },
      {
        question: msg('What if my PDF is already small enough?'),
        answer: msg('Then you get it back as it is, or only tidied up, and the page tells you it already fits.'),
      },
    ],
  },
  '/pdf/protect': {
    limits: msg('One PDF at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('How secure is the password protection?'),
        answer: msg('The PDF is encrypted with AES-256, the strongest encryption PDFs support. Without the password, the contents can\'t be read.'),
      },
      {
        question: msg('What if I forget the password?'),
        answer: msg('It can\'t be recovered: we don\'t keep your password or your file. Keep the password somewhere safe, such as a password manager.'),
      },
    ],
  },
  '/pdf/unlock': {
    limits: msg('One PDF at a time, up to 50 MB.'),
    extra: [
      {
        question: msg('Can it unlock a PDF without the password?'),
        answer: msg('If the PDF opens without a password but blocks printing, copying or editing, yes: those restrictions can be removed without one. If it needs a password to open, you have to enter it.'),
      },
      {
        question: msg('Am I allowed to unlock a PDF?'),
        answer: msg('Only unlock PDFs that are yours, or that you have permission to change.'),
      },
    ],
  },
  '/pdf/to-images': {
    limits: msg('PDFs up to 200 MB, and up to 100 pages per conversion.'),
    extra: [
      {
        question: msg('JPG or PNG?'),
        answer: msg('JPG makes smaller files and suits scans and photos. PNG is lossless, best for text and drawings, but larger.'),
      },
      {
        question: msg('Which resolution should I choose?'),
        answer: msg('Standard (150 DPI) is clear on screen. Choose High (300 DPI) for printing or zooming in, and Low (72 DPI) for thumbnails.'),
      },
    ],
  },
  '/pdf/to-jpg': {
    limits: msg('PDFs up to 200 MB, and up to 100 pages per conversion.'),
    extra: [
      {
        question: msg('Which resolution should I choose?'),
        answer: msg('Standard (150 DPI) is clear on screen. Choose High (300 DPI) for printing or zooming in, and Low (72 DPI) for thumbnails.'),
      },
      {
        question: msg('Can I convert only some pages?'),
        answer: msg('Yes. Choose "Choose pages" and type the pages you want, such as 1-3, 5, or 8- for page 8 to the end.'),
      },
      {
        question: msg('How do I download all the pages at once?'),
        answer: msg('After converting, press "Download all (ZIP)" to get every image in one ZIP file.'),
      },
      {
        question: msg('Can I get PNG images instead?'),
        answer: msg('Yes, with PDF to Images. PNG is lossless, so text and drawings stay perfectly sharp, but the files are larger.'),
      },
    ],
  },
  '/pdf/extract-text': {
    limits: msg('One PDF at a time, up to 50 MB. Scanned PDFs and Khmer text are read with text recognition, up to 10 pages.'),
    extra: [
      {
        question: msg('Does it work on scanned PDFs?'),
        answer: msg('Yes. If the PDF has no text of its own, the pages are read with text recognition (OCR) in English, Chinese and Khmer. Khmer is always read this way, because PDFs rarely store Khmer letters correctly.'),
      },
      {
        question: msg('Why is some text in the wrong order?'),
        answer: msg('Text is read from top to bottom. Pages with several columns or text boxes can come out in a different order than you read them.'),
      },
    ],
  },
  '/pdf/to-excel': {
    limits: msg('Up to 10 PDFs at a time, with 10 pages and 50 MB in total. Each page becomes its own sheet, or all go on one sheet. Pages full of Khmer text take longer to read, so convert a few of them at a time.'),
    extra: [
      {
        question: msg('Does it work on scanned PDFs?'),
        answer: msg('Yes. Pages are read with text recognition (OCR), so scanned and photographed tables work too.'),
      },
      {
        question: msg('Can I calculate with the numbers?'),
        answer: msg('Yes. Numbers become real numbers in Excel, so formulas like SUM work straight away.'),
      },
      {
        question: msg('Can I open the result in Google Sheets?'),
        answer: msg('Yes. Upload the XLSX file to Google Drive and open it with Google Sheets. It also opens in LibreOffice and in Excel on phones.'),
      },
      {
        question: msg('Can I convert several PDFs into one Excel file?'),
        answer: msg('Yes. Add up to 10 PDFs and put them in order. With "All pages on one sheet" their tables follow each other in one long table; with "One sheet for each page" each sheet is named after its PDF, like "prices-2026 p1".'),
      },
      {
        question: msg('My table continues over several pages. Can I get it as one table?'),
        answer: msg('Yes. Choose "All pages on one sheet". The rows from every page follow each other in the same columns, and headings that repeat at the top of each page are kept only once.'),
      },
      {
        question: msg('My PDF has more than 10 pages. What can I do?'),
        answer: msg('Use Split PDF first to save the pages with your tables as a smaller PDF, then convert that one.'),
      },
      {
        question: msg('Can I convert a PDF with a password?'),
        answer: msg('Not directly. If you know the password, remove it with Unlock PDF first, then convert the unlocked file.'),
      },
      { question: msg('Which languages can it read?'), answer: OCR_LANGUAGES_PDF },
    ],
  },
  '/pdf/from-word': {
    limits: msg('One Word file at a time, up to 50 MB: DOCX or DOC.'),
    extra: [
      {
        question: msg('Will the PDF look exactly like my Word document?'),
        answer: msg('Nearly always very close. Some of Word\'s fonts, such as Calibri and Cambria, are replaced by free ones with the same letter widths, so lines break in the same places. Other fonts may look a little different, so check the PDF before you send it.'),
      },
      {
        question: msg('Which languages work?'),
        answer: msg('All common ones, including Spanish, Thai, Chinese, Japanese, Korean, Arabic, Hindi and Russian.'),
      },
      {
        question: msg('Can I convert a Word file with a password?'),
        answer: msg('Not directly. Open it in Word, remove the password under File, Info, Protect Document, save it, and convert it. You can then add a password to the PDF with Protect PDF.'),
      },
    ],
  },
  '/pdf/from-document': {
    limits: msg('One file at a time, up to 50 MB: Pages, Numbers, ODT, ODS, ODP or RTF.'),
    extra: [
      {
        question: msg('Will the PDF look exactly like my document?'),
        answer: msg('Usually close. Fonts the server doesn\'t have are replaced by similar free ones, so some text may look a little different. Check the PDF before you send it.'),
      },
      {
        question: msg('How well do Numbers spreadsheets convert?'),
        answer: msg('The tables and their values come across, but some formatting may not: currency symbols, for example, can be lost. For an exact copy, export the PDF from Numbers or at icloud.com.'),
      },
      {
        question: msg('Can it convert Keynote presentations?'),
        answer: msg('Not yet. Export them as PowerPoint or PDF from Keynote, or at icloud.com.'),
      },
      {
        question: msg('My file has no extension, or the wrong one. Will it work?'),
        answer: msg('Usually, yes: what the file is comes from its contents, not its name.'),
      },
    ],
  },
  '/office/winmail-dat-opener': {
    limits: msg('One winmail.dat file at a time, up to 500 MB.'),
    extra: [
      {
        question: msg('Why did I get a winmail.dat file?'),
        answer: msg('The sender\'s Outlook sent the email in its own Rich Text format. Outlook reads it, but other email apps show everything Outlook packed inside as one file called winmail.dat, sometimes ATT00001.dat.'),
      },
      {
        question: msg('The file has no attachments. Why?'),
        answer: msg('Some winmail.dat files only hold the message\'s formatting. If there\'s message text, you can still download it here.'),
      },
      {
        question: msg('How do I stop getting winmail.dat files?'),
        answer: msg('Ask the sender to send emails to you in HTML or plain text format instead of Rich Text. The attachments then arrive as normal files.'),
      },
    ],
  },
  '/pdf/from-powerpoint': {
    limits: msg('One presentation at a time, up to 50 MB: PPTX, PPT, PPSX or PPS.'),
    extra: [
      {
        question: msg('Will the PDF look exactly like my slides?'),
        answer: msg('Nearly always very close. Fonts that only come with Office are replaced by similar free ones, so some text may look a little different. Check the PDF before you send it.'),
      },
      {
        question: msg('What happens to animations and videos?'),
        answer: msg('A PDF can\'t play them. Each slide becomes one page with everything on it, as it looks when you edit it.'),
      },
      {
        question: msg('Are speaker notes and hidden slides included?'),
        answer: msg('No. Only the slides you would show are in the PDF. To include a hidden slide, unhide it in PowerPoint and save the file first.'),
      },
      {
        question: msg('Can I convert a presentation with a password?'),
        answer: msg('Not directly. Open it in PowerPoint, remove the password under File, Info, Protect Presentation, save it, and convert it. You can then add a password to the PDF with Protect PDF.'),
      },
    ],
  },
  '/pdf/from-excel': {
    limits: msg('One Excel file at a time, up to 50 MB: XLSX, XLSM or XLS.'),
    extra: [
      {
        question: msg('How do I stop columns from ending up on another page?'),
        answer: msg('Keep "Fit all columns on the page" selected. Each sheet is made small enough for the page, and wide ones are turned sideways. With a very large number of columns the text gets small: hide or delete the ones you don\'t need first.'),
      },
      {
        question: msg('Are all sheets included?'),
        answer: msg('Yes, one after another in a single PDF. Hidden sheets are left out, and if a sheet has a print area, only that part is included.'),
      },
      {
        question: msg('Do formulas and links to other files work?'),
        answer: msg('The PDF shows the results of your formulas. Values from other files or web addresses can\'t be updated here, so save the workbook in Excel first.'),
      },
      {
        question: msg('Can I convert an Excel file with a password?'),
        answer: msg('Not directly. Open it in Excel, remove the password under File, Info, Protect Workbook, save it, and convert it. You can then add a password to the PDF with Protect PDF.'),
      },
    ],
  },
  '/pdf/to-word': {
    limits: msg('One PDF at a time, up to 50 MB and 50 pages. Scanned pages are read with text recognition, up to 10 per PDF. Khmer text takes longer: up to about one full page of it per PDF.'),
    extra: [
      {
        question: msg('Will the Word document look exactly like the PDF?'),
        answer: msg('Close, but not identical. Paragraphs, headings, fonts, bold and italic text, colours and tables are kept, so it\'s ready to edit. Pictures and drawings are not copied.'),
      },
      {
        question: msg('Does it work on scanned PDFs?'),
        answer: msg('Yes. Scanned pages are read with text recognition (OCR) in English, Chinese and Khmer. The language is found automatically for each page.'),
      },
      {
        question: msg('Does it work with Khmer PDFs?'),
        answer: msg('Yes. Most PDFs store Khmer letters wrongly, which is why Khmer often comes out garbled when you copy it or convert it elsewhere. Here the Khmer is read again from the page itself, while its fonts, sizes, colours and tables are kept. Reading Khmer takes longer, so split long Khmer documents into parts of about a page.'),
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

  const title = t(tool.title)
  const common: Faq[] = [
    {
      question: t('Is {title} free?', { title }),
      answer: tool.runs === 'browser'
        ? t('Yes. {title} is free, with no sign-up, no watermarks and no limit on how often you use it.', { title })
        : t('Yes. {title} is free, with no sign-up and no watermarks. To keep it fast for everyone, there is a limit on how many files one person can convert per minute.', { title }),
    },
    tool.runs === 'browser'
      ? {
          question: path === '/image/qr-code' ? t('Is what I type sent anywhere?') : t('Are my files uploaded?'),
          answer: path === '/image/qr-code' ? t('No. The code is made entirely in your browser: what you type never leaves your device.') : t('No. {title} works entirely in your browser: your files are processed on your own device and never leave it.', { title }),
        }
      : {
          question: t('Are my files safe?'),
          answer: t('Your files are sent over an encrypted connection, processed on {site}\'s servers, and then deleted. Large files and results pass through temporary storage that is cleared automatically within two days. Nobody looks at them, and they are never used for anything else. The Privacy Policy has the details.', { site: SITE_NAME }),
          privacy: true,
        },
    { question: path === '/image/qr-code' ? t('How much can a QR code hold?') : t('How big can my files be?'), answer: t(faq.limits) },
    {
      question: t('Does it work on my phone?'),
      answer: t('Yes. It works in any modern browser on phones, tablets and computers, including iPhone, Android, Windows and Mac. There is nothing to install.'),
    },
  ]
  return [...faq.extra.map(item => ({ question: t(item.question), answer: t(item.answer) })), ...common]
}
