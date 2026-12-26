// What Open Any File tells visitors about each kind of file (lib/fileDetect.ts finds
// it): its name, what it is in plain words, and what to do: our tools that take it,
// and advice. Keep the advice true and checkable: apps and menus named here must
// exist as described. Don't promise tools that aren't built yet.

import type { FileKind } from '@/lib/fileDetect'
import { msg } from '@/lib/i18n'

export type KindGroup = 'image' | 'document' | 'spreadsheet' | 'presentation' | 'email' | 'archive' | 'media' | 'program' | 'text' | 'unknown'

export interface KindInfo {
  /** Short name: msg() */
  name: string
  group: KindGroup
  /** What it is, in a sentence: msg() */
  about: string
  /** How to open it without Filekit, a sentence each: msg() */
  advice: string[]
  /** Filekit tools that take it, the most useful first */
  tools: string[]
  /** Apple files carry a picture of their first page, shown at once */
  preview?: boolean
}

const PHOTO_TOOLS = ['/image/compress', '/image/resize', '/image/jpg-to-pdf', '/image/convert']

const WORD_ELSEWHERE = msg('Without Word, open it for free in Word for the web (with a Microsoft account), Google Docs or LibreOffice.')
const EXCEL_ELSEWHERE = msg('Without Excel, open it for free in Excel for the web (with a Microsoft account), Google Sheets or LibreOffice.')
const POWERPOINT_ELSEWHERE = msg('Without PowerPoint, open it for free in PowerPoint for the web (with a Microsoft account), Google Slides or LibreOffice.')
const ARCHIVE_APPS = msg('Recent versions of Windows 11 open it in File Explorer. Otherwise, use a free app such as 7-Zip on Windows or The Unarchiver on a Mac.')

export const KIND_INFO: Record<FileKind, KindInfo> = {
  'jpeg': {
    name: msg('JPG image'),
    group: 'image',
    about: msg('A photo or picture, in the most common image format.'),
    advice: [msg('Opens on any phone or computer, and in any web browser.')],
    tools: PHOTO_TOOLS,
  },
  'png': {
    name: msg('PNG image'),
    group: 'image',
    about: msg('A picture, often a screenshot or graphic, that can have a transparent background.'),
    advice: [msg('Opens on any phone or computer, and in any web browser.')],
    tools: PHOTO_TOOLS,
  },
  'gif': {
    name: msg('GIF image'),
    group: 'image',
    about: msg('A small picture, sometimes animated.'),
    advice: [msg('Opens in any web browser: drag it into a browser window.')],
    tools: ['/image/convert', '/image/to-pdf'],
  },
  'webp': {
    name: msg('WebP image'),
    group: 'image',
    about: msg('A picture in a newer format made for websites: smaller files than JPG or PNG.'),
    advice: [msg('Opens in any modern web browser. Some apps and upload forms don\'t accept it yet: convert it to JPG or PNG.')],
    tools: ['/image/convert', '/image/jpg-to-pdf', '/image/compress'],
  },
  'bmp': {
    name: msg('BMP image'),
    group: 'image',
    about: msg('A picture in an older, uncompressed format, so the file is large.'),
    advice: [msg('Convert it to JPG or PNG to make it much smaller and easier to share.')],
    tools: ['/image/convert', '/image/to-pdf'],
  },
  'tiff': {
    name: msg('TIFF image'),
    group: 'image',
    about: msg('A high-quality picture, often from a scanner. It can hold several pages.'),
    advice: [msg('Opens in Photos on Windows and Preview on a Mac, but most web browsers can\'t show it.')],
    tools: ['/image/to-pdf', '/image/extract-text'],
  },
  'heic': {
    name: msg('HEIC photo'),
    group: 'image',
    about: msg('A photo in a format that iPhones, iPads and some Android phones, such as Samsung Galaxy phones, use to save space.'),
    advice: [msg('Macs, iPhones and iPads open it, and so does the phone that took it. On Windows, other phones and many websites it often has to be converted to JPG first.')],
    tools: ['/image/heic-to-jpg', '/image/convert', '/image/compress'],
  },
  'avif': {
    name: msg('AVIF image'),
    group: 'image',
    about: msg('A picture in a new format that makes very small files.'),
    advice: [msg('Opens in current web browsers. Many apps and upload forms don\'t accept it yet: convert it to JPG or PNG.')],
    tools: ['/image/convert'],
  },
  'raw': {
    name: msg('Camera RAW photo'),
    group: 'image',
    about: msg('A photo straight from a camera\'s sensor, before it\'s turned into a JPG: the best quality for editing, but many apps can\'t show it.'),
    advice: [
      msg('Open it in the app from your camera\'s maker, or in a photo editor that reads RAW files, such as Lightroom, or darktable and RawTherapee, which are free.'),
      msg('Photos on a Mac opens RAW files from many cameras. On Windows, Photos can open many of them after you add the free Raw Image Extension from the Microsoft Store.'),
      msg('To share it, export it as a JPG from one of these apps.'),
    ],
    tools: [],
  },
  'pdf': {
    name: msg('PDF document'),
    group: 'document',
    about: msg('A document that looks the same on every device, ready to read or print.'),
    advice: [msg('Opens in any web browser: drag it into a browser window, or double-click it.')],
    tools: ['/pdf/to-word', '/pdf/compress', '/pdf/edit', '/pdf/to-jpg'],
  },
  'docx': {
    name: msg('Word document'),
    group: 'document',
    about: msg('A document made with Microsoft Word, or an app that saves in Word\'s format.'),
    advice: [WORD_ELSEWHERE],
    tools: ['/pdf/from-word'],
  },
  'doc': {
    name: msg('Word 97–2003 document'),
    group: 'document',
    about: msg('A document in the format older versions of Microsoft Word used.'),
    advice: [WORD_ELSEWHERE],
    tools: ['/pdf/from-word'],
  },
  'xlsx': {
    name: msg('Excel spreadsheet'),
    group: 'spreadsheet',
    about: msg('A spreadsheet made with Microsoft Excel, or an app that saves in Excel\'s format.'),
    advice: [EXCEL_ELSEWHERE],
    tools: ['/pdf/from-excel'],
  },
  'xls': {
    name: msg('Excel 97–2003 spreadsheet'),
    group: 'spreadsheet',
    about: msg('A spreadsheet in the format older versions of Microsoft Excel used.'),
    advice: [EXCEL_ELSEWHERE],
    tools: ['/pdf/from-excel'],
  },
  'pptx': {
    name: msg('PowerPoint presentation'),
    group: 'presentation',
    about: msg('A slide show made with Microsoft PowerPoint, or an app that saves in its format.'),
    advice: [POWERPOINT_ELSEWHERE],
    tools: ['/pdf/from-powerpoint'],
  },
  'ppt': {
    name: msg('PowerPoint 97–2003 presentation'),
    group: 'presentation',
    about: msg('A slide show in the format older versions of Microsoft PowerPoint used.'),
    advice: [POWERPOINT_ELSEWHERE],
    tools: ['/pdf/from-powerpoint'],
  },
  'protected-office': {
    name: msg('Password-protected Office file'),
    group: 'document',
    about: msg('A Word, Excel or PowerPoint file locked with a password: everything in it is encrypted.'),
    advice: [msg('Open it in Word, Excel or PowerPoint and type the password. If you don\'t know it, ask the person who sent it.')],
    tools: [],
  },
  'pages': {
    name: msg('Apple Pages document'),
    group: 'document',
    about: msg('A document from Pages, Apple\'s word processor for Macs, iPhones and iPads.'),
    advice: [
      msg('On a Mac, iPhone or iPad, it opens in Pages, which is free.'),
      msg('On Windows or Android, sign in at icloud.com with a free Apple Account, open the file in Pages there, and download a copy as Word or PDF.'),
    ],
    tools: ['/pdf/from-document'],
    preview: true,
  },
  'numbers': {
    name: msg('Apple Numbers spreadsheet'),
    group: 'spreadsheet',
    about: msg('A spreadsheet from Numbers, Apple\'s spreadsheet app for Macs, iPhones and iPads.'),
    advice: [
      msg('On a Mac, iPhone or iPad, it opens in Numbers, which is free.'),
      msg('On Windows or Android, sign in at icloud.com with a free Apple Account, open the file in Numbers there, and download a copy as Excel or PDF.'),
    ],
    tools: ['/pdf/from-document'],
    preview: true,
  },
  'keynote': {
    name: msg('Apple Keynote presentation'),
    group: 'presentation',
    about: msg('A slide show from Keynote, Apple\'s presentation app for Macs, iPhones and iPads.'),
    advice: [
      msg('On a Mac, iPhone or iPad, it opens in Keynote, which is free.'),
      msg('On Windows or Android, sign in at icloud.com with a free Apple Account, open the file in Keynote there, and download a copy as PowerPoint or PDF.'),
    ],
    tools: [],
    preview: true,
  },
  'odt': {
    name: msg('OpenDocument text'),
    group: 'document',
    about: msg('A document in the open format used by LibreOffice and OpenOffice.'),
    advice: [msg('Opens in Microsoft Word, Google Docs and LibreOffice, which is free.')],
    tools: ['/pdf/from-document'],
  },
  'ods': {
    name: msg('OpenDocument spreadsheet'),
    group: 'spreadsheet',
    about: msg('A spreadsheet in the open format used by LibreOffice and OpenOffice.'),
    advice: [msg('Opens in Microsoft Excel, Google Sheets and LibreOffice, which is free.')],
    tools: ['/pdf/from-document'],
  },
  'odp': {
    name: msg('OpenDocument presentation'),
    group: 'presentation',
    about: msg('A slide show in the open format used by LibreOffice and OpenOffice.'),
    advice: [msg('Opens in Microsoft PowerPoint, Google Slides and LibreOffice, which is free.')],
    tools: ['/pdf/from-document'],
  },
  'rtf': {
    name: msg('Rich Text document'),
    group: 'document',
    about: msg('A document with simple formatting, in a format almost every word processor reads.'),
    advice: [msg('Opens in Microsoft Word, Google Docs and LibreOffice, and in TextEdit on a Mac.')],
    tools: ['/pdf/from-document'],
  },
  'epub': {
    name: msg('EPUB e-book'),
    group: 'document',
    about: msg('An e-book: its text adjusts to the size of your screen.'),
    advice: [msg('Opens in Apple Books on a Mac, iPhone or iPad, and in free e-book reader apps on Windows and Android.')],
    tools: [],
  },
  'xps': {
    name: msg('XPS document'),
    group: 'document',
    about: msg('A Microsoft document format similar to PDF, often made by printing to "Microsoft XPS Document Writer".'),
    advice: [msg('On Windows, it opens in XPS Viewer, which you can add as an optional feature in Settings if it isn\'t there.')],
    tools: [],
  },
  'tnef': {
    name: msg('winmail.dat (Outlook attachment)'),
    group: 'email',
    about: msg('Something Outlook adds to emails sent in its own format: the real attachments, and sometimes the message\'s formatting, are packed inside, where other email apps can\'t reach them.'),
    advice: [msg('Ask the sender to send it again with the message in HTML or plain text format instead of Rich Text. The attachments then arrive as normal files.')],
    tools: ['/office/winmail-dat-opener'],
  },
  'msg': {
    name: msg('Outlook message'),
    group: 'email',
    about: msg('An email saved from Microsoft Outlook, with its attachments.'),
    advice: [msg('Opens in Outlook on Windows. Without Outlook, ask the sender to forward the email itself instead of attaching it.')],
    tools: [],
  },
  'eml': {
    name: msg('Email message'),
    group: 'email',
    about: msg('An email saved as a file, with its attachments.'),
    advice: [msg('Opens in most email apps, such as Outlook, Apple Mail and Thunderbird.')],
    tools: [],
  },
  'zip': {
    name: msg('ZIP archive'),
    group: 'archive',
    about: msg('Several files packed into one, to send them together.'),
    advice: [msg('Windows and Macs open it without extra apps: double-click it, then copy the files out.')],
    tools: [],
  },
  'rar': {
    name: msg('RAR archive'),
    group: 'archive',
    about: msg('Several files packed and compressed into one.'),
    advice: [ARCHIVE_APPS],
    tools: [],
  },
  '7z': {
    name: msg('7-Zip archive'),
    group: 'archive',
    about: msg('Several files packed and compressed into one.'),
    advice: [ARCHIVE_APPS],
    tools: [],
  },
  'exe': {
    name: msg('Windows program'),
    group: 'program',
    about: msg('An app or installer for Windows.'),
    advice: [msg('Only open it if you trust where it came from. It runs only on Windows, not on Macs, phones or tablets.')],
    tools: [],
  },
  'mp4': {
    name: msg('MP4 video'),
    group: 'media',
    about: msg('A video, or sometimes audio, in the most common format.'),
    advice: [msg('Plays on almost any phone or computer, and in web browsers.')],
    tools: [],
  },
  'mov': {
    name: msg('QuickTime video'),
    group: 'media',
    about: msg('A video, often from an iPhone or a Mac.'),
    advice: [msg('Plays on Macs and iPhones, and on Windows in most video apps, such as VLC, which is free.')],
    tools: [],
  },
  'mp3': {
    name: msg('MP3 audio'),
    group: 'media',
    about: msg('Music or other audio, in the most common format.'),
    advice: [msg('Plays on any phone or computer, and in web browsers.')],
    tools: [],
  },
  'text': {
    name: msg('Plain text'),
    group: 'text',
    about: msg('Text without formatting: notes, a list, data or settings.'),
    advice: [msg('Opens in Notepad on Windows and TextEdit on a Mac.')],
    tools: [],
  },
  'unknown': {
    name: msg('Unknown file'),
    group: 'unknown',
    about: msg('We couldn\'t recognise this file.'),
    advice: [
      msg('It may be data that only the app that made it can use, as many .dat files are.'),
      msg('It may be damaged or incomplete: try downloading it again.'),
      msg('Ask the person who sent it which app it\'s for.'),
    ],
    tools: [],
  },
}

/** The name with the right extension: the wrong one replaced, or one added. */
export function correctedName(name: string, extension: string, right: string): string {
  const base = extension ? name.slice(0, name.length - extension.length - 1) : name
  return `${base || 'file'}.${right}`
}
