// A page for each kind of file people struggle to open: /open/heic and so on. What
// it is, how to open it on each device, a converter and common problems, written
// for people in the US, Canada and Australia. pages/open/[type].vue shows them.
//
// Keep every fact checkable: apps, menus and settings named here must exist as
// described (they were checked when `updated` was set). No statistics.

// Relative imports: nuxt.config.ts reads this file, before the @/ alias exists
import type { FileKind } from './fileDetect'
import { msg } from './i18n'

export interface OpenPage {
  /** /open/<slug> */
  slug: string
  /** The kind of file it's about, or files without an extension (any kind) */
  kind: FileKind | 'no-extension'
  /** Other kinds it's about too: ODS and ODP for the ODT page */
  also?: FileKind[]
  /** The page heading: msg() */
  title: string
  /** Search result title (under ~50 characters) and description (120–160): msg() */
  seoTitle: string
  seoDescription: string
  intro: string
  /** "What is it?": its heading and paragraphs, msg() */
  aboutHeading: string
  about: string[]
  /** How to open it on each device: msg() */
  devicesHeading: string
  devices: { device: string, steps: string[] }[]
  /** The converter: files dropped here open in this page (a tool, or /open), already loaded */
  convert: { to: string, title: string, accept: string[], multiple: boolean, text: string }
  /** Common problems, as questions and answers (also given as FAQ data): msg() */
  problems: { question: string, answer: string }[]
  updated: string
}

export const openPages: OpenPage[] = [
  {
    slug: 'heic',
    kind: 'heic',
    title: msg('HEIC Files: What They Are and How to Open Them'),
    seoTitle: msg('What Is a HEIC File? How to Open It on Any Device'),
    seoDescription: msg('What a HEIC file is, why iPhones and Samsung phones save photos in it, and how to open one on Windows, Mac, Android or iPhone, or convert it to JPG for free.'),
    intro: msg('Someone sent you a photo ending in .heic, or your computer won\'t open the pictures from your phone. Here\'s what HEIC is, how to open it on any device, and how to turn it into a JPG that opens everywhere.'),
    aboutHeading: msg('What is a HEIC file?'),
    about: [
      msg('HEIC is a photo format: a kind of HEIF (High Efficiency Image File Format) in which the picture is compressed the same way as HEVC video. Its photos are often much smaller than JPGs of the same quality.'),
      msg('iPhones and iPads have saved photos as HEIC since iOS 11, in 2017. Some Android phones can too, such as Samsung Galaxy phones with High efficiency pictures turned on in the camera settings.'),
      msg('The catch: Windows, many websites and upload forms, and older phones can\'t open it without help.'),
    ],
    devicesHeading: msg('How to open a HEIC file'),
    devices: [
      {
        device: msg('Windows'),
        steps: [
          msg('The Photos app opens HEIC photos once two extensions from the Microsoft Store are installed: HEIF Image Extensions, which is free, and HEVC Video Extensions, which has a small charge. Some computers come with them already.'),
          msg('Or convert the photos to JPG below: it\'s free, and there\'s nothing to install.'),
        ],
      },
      {
        device: msg('Mac'),
        steps: [
          msg('Photos and Preview open HEIC photos: double-click one.'),
          msg('To make a JPG, open the photo in Preview, choose File › Export, and pick JPEG.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('The Photos app opens them.'),
          msg('To have photos arrive as JPG when you copy them to a computer with a cable, go to Settings › Photos and, under Transfer to Mac or PC, choose Automatic.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Most recent phones open HEIC photos in Google Photos or the phone\'s gallery app.'),
          msg('If yours doesn\'t, convert the photo to JPG below.'),
        ],
      },
    ],
    convert: {
      to: '/image/heic-to-jpg',
      title: msg('HEIC to JPG'),
      accept: ['image/heic', 'image/heif', '.heic', '.heif'],
      multiple: true,
      text: msg('Drop your HEIC photos here: they open in HEIC to JPG, ready to convert. Converting happens in your browser, so your photos are never uploaded.'),
    },
    problems: [
      {
        question: msg('Why does a website say my photo isn\'t supported?'),
        answer: msg('Many upload forms only accept JPG and PNG. Convert the HEIC photo to JPG and upload that instead.'),
      },
      {
        question: msg('Windows says I need an extension to open it. What do I do?'),
        answer: msg('Install HEIF Image Extensions and HEVC Video Extensions from the Microsoft Store, and Photos will open it. If you\'d rather not, convert the photo to JPG here instead.'),
      },
      {
        question: msg('Can I just rename a .heic file to .jpg?'),
        answer: msg('No. Renaming doesn\'t change what\'s inside, so apps still can\'t open it. Convert it instead.'),
      },
      {
        question: msg('Does converting HEIC to JPG lose quality?'),
        answer: msg('Not visibly at high quality. The JPG is usually larger than the HEIC file, because JPG compresses less efficiently.'),
      },
      {
        question: msg('How do I stop my phone from saving HEIC photos?'),
        answer: msg('On an iPhone, go to Settings › Camera › Formats and choose Most Compatible. On a Samsung Galaxy phone, turn off High efficiency pictures in the Camera app\'s settings. Photos you already have stay HEIC.'),
      },
      {
        question: msg('Is HEIC the same as HEIF?'),
        answer: msg('Nearly. HEIF is the file format; HEIC is the usual name for HEIF photos compressed like HEVC video, which is what phones make. Some phones and apps use the .heif extension for the same kind of photo.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'webp',
    kind: 'webp',
    title: msg('WebP Files: What They Are and How to Open Them'),
    seoTitle: msg('What Is a WebP File? How to Open or Convert It'),
    seoDescription: msg('What a WebP file is, why pictures saved from websites end up as WebP, and how to open one on any device or convert it to JPG or PNG for free.'),
    intro: msg('You saved a picture from a website and got a .webp file, or an upload form won\'t take it. Here\'s what WebP is, how to open it, and how to turn it into a JPG or PNG.'),
    aboutHeading: msg('What is a WebP file?'),
    about: [
      msg('WebP is an image format from Google, first released in 2010 for the web. Its pictures are usually smaller than JPGs or PNGs of the same quality, so pages load faster, and it can keep transparency and animation too.'),
      msg('Many websites send their pictures as WebP, so that\'s what you get when you save one. Browsers show it without trouble, but some older apps and many upload forms don\'t accept it.'),
    ],
    devicesHeading: msg('How to open a WebP file'),
    devices: [
      {
        device: msg('Windows'),
        steps: [
          msg('Any web browser opens it: drag the file into Edge, Chrome or Firefox.'),
          msg('If an app won\'t take it, convert it to JPG or PNG below.'),
        ],
      },
      {
        device: msg('Mac'),
        steps: [
          msg('On a current Mac, Preview and Safari open WebP pictures: double-click one.'),
          msg('To make a JPG or PNG, open it in Preview, choose File › Export, and pick the format.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Current versions of iOS and iPadOS show WebP pictures in Safari and the Files app.'),
          msg('If an app won\'t take one, convert it to JPG below.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Android phones open WebP pictures in Google Photos, the gallery app and Chrome.'),
        ],
      },
    ],
    convert: {
      to: '/image/convert',
      title: msg('Convert Images'),
      accept: ['image/webp', '.webp'],
      multiple: true,
      text: msg('Drop your WebP pictures here: they open in Convert Images, ready to turn into JPG or PNG. Converting happens in your browser, so your pictures are never uploaded.'),
    },
    problems: [
      {
        question: msg('Why do pictures I save from websites come out as WebP?'),
        answer: msg('The website sent the picture as WebP to make the page load faster, and your browser saves it as it arrived. Convert it to JPG or PNG if you need another format.'),
      },
      {
        question: msg('Why does an upload form reject my WebP picture?'),
        answer: msg('Many forms only accept JPG and PNG. Convert the picture to JPG and upload that instead.'),
      },
      {
        question: msg('Can I just rename a .webp file to .jpg?'),
        answer: msg('No. Renaming doesn\'t change what\'s inside, so apps that don\'t read WebP still can\'t open it. Convert it instead.'),
      },
      {
        question: msg('Should I convert WebP to JPG or PNG?'),
        answer: msg('JPG for photos: the files are smaller and open everywhere. PNG for logos, screenshots and pictures with a transparent background, because JPG can\'t keep transparency.'),
      },
      {
        question: msg('What happens to an animated WebP?'),
        answer: msg('JPG and PNG can\'t hold animation, so converting keeps only the first frame.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'avif',
    kind: 'avif',
    title: msg('AVIF Files: What They Are and How to Open Them'),
    seoTitle: msg('What Is an AVIF File? How to Open or Convert It'),
    seoDescription: msg('What an AVIF file is, why some websites use it for pictures, and how to open one on Windows, Mac, iPhone or Android, or convert it to JPG or PNG for free.'),
    intro: msg('You saved a picture and got a .avif file that your computer or an upload form won\'t take. Here\'s what AVIF is, how to open it, and how to turn it into a JPG or PNG.'),
    aboutHeading: msg('What is an AVIF file?'),
    about: [
      msg('AVIF (AV1 Image File Format) is an image format based on AV1 video compression, from the Alliance for Open Media, a group of tech companies. Version 1.0 came out in 2019.'),
      msg('Its pictures are often smaller than WebP or JPG at the same quality, and it can keep transparency and animation, so more and more websites use it. Being newer, it\'s supported by fewer apps and upload forms.'),
    ],
    devicesHeading: msg('How to open an AVIF file'),
    devices: [
      {
        device: msg('Windows'),
        steps: [
          msg('Current versions of Chrome, Edge and Firefox open it: drag the file into a browser window.'),
          msg('The Photos app opens AVIF pictures once the free AV1 Video Extension from the Microsoft Store is installed. Some computers come with it already.'),
        ],
      },
      {
        device: msg('Mac'),
        steps: [
          msg('On macOS Ventura (13) and later, Preview and Safari open AVIF pictures: double-click one.'),
          msg('On older Macs, convert it to JPG below.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('iOS and iPadOS 16 and later show AVIF pictures in Safari and the Files app.'),
          msg('If an app won\'t take one, convert it to JPG below.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Android 12 and later can show AVIF pictures, and Chrome opens them on any recent phone.'),
        ],
      },
    ],
    convert: {
      to: '/image/convert',
      title: msg('Convert Images'),
      accept: ['image/avif', '.avif'],
      multiple: true,
      text: msg('Drop your AVIF pictures here: they open in Convert Images, ready to turn into JPG or PNG. Converting happens in your browser, so your pictures are never uploaded.'),
    },
    problems: [
      {
        question: msg('Why does an upload form reject my AVIF picture?'),
        answer: msg('Many forms only accept JPG and PNG. Convert the picture to JPG and upload that instead.'),
      },
      {
        question: msg('Can I just rename a .avif file to .jpg?'),
        answer: msg('No. Renaming doesn\'t change what\'s inside, so apps that don\'t read AVIF still can\'t open it. Convert it instead.'),
      },
      {
        question: msg('The converter says the picture can\'t be read. Why?'),
        answer: msg('Converting happens in your browser, so the browser has to support AVIF. Update it, or try a current version of Chrome, Edge, Firefox or Safari.'),
      },
      {
        question: msg('What\'s the difference between AVIF and WebP?'),
        answer: msg('Both are modern image formats for the web. AVIF is newer and often makes smaller files at the same quality; WebP works in more apps.'),
      },
      {
        question: msg('Should I convert AVIF to JPG or PNG?'),
        answer: msg('JPG for photos: the files are smaller and open everywhere. PNG for logos, screenshots and pictures with a transparent background, because JPG can\'t keep transparency.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'no-extension',
    kind: 'no-extension',
    title: msg('Files With No Extension: How to Open Them'),
    seoTitle: msg('How to Open a File With No Extension'),
    seoDescription: msg('Got a file with no extension that nothing will open? Find out what it really is from its contents, add the right extension, and open it. Free, in your browser.'),
    intro: msg('A file with no ending like .pdf or .jpg after its name won\'t open, because your computer doesn\'t know what it is. Here\'s how to find out what\'s inside and give it the right extension.'),
    aboutHeading: msg('What is a file extension?'),
    about: [
      msg('The extension is the last part of a file name, after the dot: .pdf, .jpg, .docx. Your computer uses it to choose the app that opens the file.'),
      msg('Files sometimes lose it: some email and chat apps drop it, it gets deleted while renaming, or a download is saved under a plain name. What\'s inside is usually fine; only the name is missing its ending.'),
      msg('Most file types start with a few bytes that identify them. Open Any File reads those, tells you what the file really is, and can save a copy with the right extension.'),
    ],
    devicesHeading: msg('How to add an extension'),
    devices: [
      {
        device: msg('Windows'),
        steps: [
          msg('Windows hides extensions at first. To show them in Windows 11, open File Explorer and choose View › Show › File name extensions. In Windows 10, tick File name extensions on the View tab.'),
          msg('Select the file, press F2, type the extension at the end of the name (for example .pdf), and press Enter. Windows asks you to confirm: choose Yes.'),
        ],
      },
      {
        device: msg('Mac'),
        steps: [
          msg('To show extensions, choose Finder › Settings › Advanced and tick Show all filename extensions.'),
          msg('Click the file, press Return, add the extension at the end of the name, and press Return again. When the Mac asks, choose to use the new extension.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('In the Files app, touch and hold the file, choose Rename, and add the extension at the end of the name.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Most file manager apps can rename a file: add the extension at the end of its name.'),
        ],
      },
    ],
    convert: {
      to: '/open',
      title: msg('Open Any File'),
      accept: ['*'],
      multiple: false,
      text: msg('Drop the file here: Open Any File tells you what it really is and can save a copy with the right extension. The file is read in your browser and never uploaded.'),
    },
    problems: [
      {
        question: msg('How do I know which extension to add?'),
        answer: msg('Drop the file into Open Any File. It reads the first bytes of the file, which show what kind it is, and tells you the extension to use.'),
      },
      {
        question: msg('Does adding an extension change the file?'),
        answer: msg('No. Only the name changes; what\'s inside stays the same. If you pick the wrong extension, rename it again.'),
      },
      {
        question: msg('I added the extension and it still won\'t open. Why?'),
        answer: msg('The file may be damaged or only partly downloaded, or it may need an app you don\'t have. Open Any File tells you what it is and which apps open it.'),
      },
      {
        question: msg('Is it safe to open a file with no extension?'),
        answer: msg('Check what it is first. If Open Any File says it\'s a Windows program, don\'t run it unless you trust the sender and expected it.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'pages',
    kind: 'pages',
    title: msg('Pages Files: What They Are and How to Open Them'),
    seoTitle: msg('How to Open a .pages File on Windows or Android'),
    seoDescription: msg('What a .pages file is, how to open it on a Mac, iPhone, Windows PC or Android phone, and how to turn it into a Word document or PDF. See its first page for free.'),
    intro: msg('Someone sent you a file ending in .pages and Word won\'t open it. Here\'s what it is, how to open it on any device, and how to get a Word or PDF copy.'),
    aboutHeading: msg('What is a .pages file?'),
    about: [
      msg('A .pages file is a document made in Pages, Apple\'s word processor for Macs, iPhones and iPads. Pages is free on Apple devices, but there\'s no version for Windows or Android, and Word can\'t open its files.'),
      msg('Filekit converts .pages files to PDF, with no Apple Account or app needed. Most .pages files also hold a picture of the first page, which Open Any File shows without uploading anything.'),
    ],
    devicesHeading: msg('How to open a .pages file'),
    devices: [
      {
        device: msg('Mac'),
        steps: [
          msg('Double-click the file to open it in Pages. If it isn\'t installed, it\'s free in the App Store.'),
          msg('To make a Word file or PDF, choose File › Export To and pick the format.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Tap the file to open it in Pages, which is free in the App Store.'),
          msg('To send it as Word or PDF, tap the More button, choose Export, and pick the format.'),
        ],
      },
      {
        device: msg('Windows'),
        steps: [
          msg('Sign in at icloud.com with a free Apple Account, open Pages, and upload the file. It opens in your browser.'),
          msg('To keep a copy you can open in Word, choose Download a Copy and pick Word or PDF.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('There\'s no Pages app for Android. Convert the file to PDF above, and it opens on any phone.'),
          msg('To edit it, ask the sender to export it as Word, or use icloud.com on a computer.'),
        ],
      },
    ],
    convert: {
      to: '/pdf/from-document',
      title: msg('Pages to PDF'),
      accept: ['.pages'],
      multiple: false,
      text: msg('Drop the .pages file here: it opens in Pages, ODT & RTF to PDF, ready to convert. The file is uploaded to be converted, and deleted afterwards.'),
    },
    problems: [
      {
        question: msg('Why won\'t Word open my .pages file?'),
        answer: msg('Word doesn\'t read Apple\'s format. Export a Word copy first: in Pages on a Mac, iPhone or iPad, or at icloud.com on any computer.'),
      },
      {
        question: msg('Can I open it without an Apple Account?'),
        answer: msg('Yes: convert it to PDF here to read it. To edit it, ask the sender to export it as Word and send it again.'),
      },
      {
        question: msg('Will the PDF look like the original?'),
        answer: msg('Usually close. Fonts Filekit doesn\'t have are replaced by similar ones, so check the PDF. For an exact copy, export it from Pages or at icloud.com.'),
      },
      {
        question: msg('What happens if I rename it to .zip?'),
        answer: msg('Most of these files are zip archives, so you\'ll see the parts inside, including a preview picture. The content itself is in Apple\'s own format, so it still needs Apple\'s apps or iCloud.'),
      },
      {
        question: msg('Will the Word copy look the same?'),
        answer: msg('Usually close. Fonts the other computer doesn\'t have are replaced, and some layouts may shift, so check the copy before you send it on.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'numbers',
    kind: 'numbers',
    title: msg('Numbers Files: What They Are and How to Open Them'),
    seoTitle: msg('How to Open a .numbers File on Windows or Android'),
    seoDescription: msg('What a .numbers file is, how to open it on a Mac, iPhone, Windows PC or Android phone, and how to turn it into an Excel spreadsheet. See its first sheet for free.'),
    intro: msg('Someone sent you a file ending in .numbers and Excel won\'t open it. Here\'s what it is, how to open it on any device, and how to get an Excel copy.'),
    aboutHeading: msg('What is a .numbers file?'),
    about: [
      msg('A .numbers file is a spreadsheet made in Numbers, Apple\'s spreadsheet app for Macs, iPhones and iPads. Numbers is free on Apple devices, but there\'s no version for Windows or Android, and Excel can\'t open its files.'),
      msg('Filekit converts .numbers files to PDF, with no Apple Account or app needed. The tables and their values come across, but some formatting, such as currency symbols, can be lost.'),
    ],
    devicesHeading: msg('How to open a .numbers file'),
    devices: [
      {
        device: msg('Mac'),
        steps: [
          msg('Double-click the file to open it in Numbers. If it isn\'t installed, it\'s free in the App Store.'),
          msg('To make an Excel file, CSV or PDF, choose File › Export To and pick the format.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Tap the file to open it in Numbers, which is free in the App Store.'),
          msg('To send it as Excel or PDF, tap the More button, choose Export, and pick the format.'),
        ],
      },
      {
        device: msg('Windows'),
        steps: [
          msg('Sign in at icloud.com with a free Apple Account, open Numbers, and upload the file. It opens in your browser.'),
          msg('To keep a copy you can open in Excel, choose Download a Copy and pick Excel.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('There\'s no Numbers app for Android. Convert the file to PDF above to read its tables.'),
          msg('To edit it, ask the sender to export it as Excel, or use icloud.com on a computer.'),
        ],
      },
    ],
    convert: {
      to: '/pdf/from-document',
      title: msg('Numbers to PDF'),
      accept: ['.numbers'],
      multiple: false,
      text: msg('Drop the .numbers file here: it opens in Pages, ODT & RTF to PDF, ready to convert. The file is uploaded to be converted, and deleted afterwards.'),
    },
    problems: [
      {
        question: msg('Why won\'t Excel open my .numbers file?'),
        answer: msg('Excel doesn\'t read Apple\'s format. Export an Excel copy first: in Numbers on a Mac, iPhone or iPad, or at icloud.com on any computer.'),
      },
      {
        question: msg('Can I open it without an Apple Account?'),
        answer: msg('Yes: convert it to PDF here to read its tables. To edit it, ask the sender to export it as Excel and send it again.'),
      },
      {
        question: msg('What happens if I rename it to .zip?'),
        answer: msg('Most of these files are zip archives, so you\'ll see the parts inside, including a preview picture. The content itself is in Apple\'s own format, so it still needs Apple\'s apps or iCloud.'),
      },
      {
        question: msg('Will my formulas still work in Excel?'),
        answer: msg('Most data and formulas come across, but formatting and features only Numbers has may change. Check the copy before you send it on.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'keynote',
    kind: 'keynote',
    title: msg('Keynote Files: What They Are and How to Open Them'),
    seoTitle: msg('How to Open a Keynote (.key) File on Windows'),
    seoDescription: msg('What a Keynote .key file is, how to open it on a Mac, iPhone, Windows PC or Android phone, and how to turn it into PowerPoint or PDF. See its first slide for free.'),
    intro: msg('Someone sent you a presentation ending in .key and PowerPoint won\'t open it. Here\'s what it is, how to open it on any device, and how to get a PowerPoint or PDF copy.'),
    aboutHeading: msg('What is a .key file?'),
    about: [
      msg('A .key file is a presentation made in Keynote, Apple\'s slide show app for Macs, iPhones and iPads. Keynote is free on Apple devices, but there\'s no version for Windows or Android, and PowerPoint can\'t open its files.'),
      msg('Most .key files also hold a picture of the first slide. Drop the file above to see it, with no account needed.'),
    ],
    devicesHeading: msg('How to open a .key file'),
    devices: [
      {
        device: msg('Mac'),
        steps: [
          msg('Double-click the file to open it in Keynote. If it isn\'t installed, it\'s free in the App Store.'),
          msg('To make a PowerPoint file or PDF, choose File › Export To and pick the format.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Tap the file to open it in Keynote, which is free in the App Store.'),
          msg('To send it as PowerPoint or PDF, tap the More button, choose Export, and pick the format.'),
        ],
      },
      {
        device: msg('Windows'),
        steps: [
          msg('Sign in at icloud.com with a free Apple Account, open Keynote, and upload the file. It opens in your browser.'),
          msg('To keep a copy you can open in PowerPoint, choose Download a Copy and pick PowerPoint or PDF.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('There\'s no Keynote app for Android. Drop the file above to see its first slide.'),
          msg('For the whole presentation, ask the sender to export it as PowerPoint or PDF, or use icloud.com on a computer.'),
        ],
      },
    ],
    convert: {
      to: '/open',
      title: msg('See the first slide'),
      accept: ['.key'],
      multiple: false,
      text: msg('Drop the .key file here: Open Any File shows a picture of its first slide and the ways to open it. The file is read in your browser and never uploaded.'),
    },
    problems: [
      {
        question: msg('Why won\'t PowerPoint open my .key file?'),
        answer: msg('PowerPoint doesn\'t read Apple\'s format. Export a PowerPoint copy first: in Keynote on a Mac, iPhone or iPad, or at icloud.com on any computer.'),
      },
      {
        question: msg('Can Filekit convert Keynote to PowerPoint?'),
        answer: msg('Not at the moment. Filekit shows the first slide; for a PowerPoint or PDF copy, use Keynote or icloud.com.'),
      },
      {
        question: msg('What happens if I rename it to .zip?'),
        answer: msg('Most of these files are zip archives, so you\'ll see the parts inside, including a preview picture. The content itself is in Apple\'s own format, so it still needs Apple\'s apps or iCloud.'),
      },
      {
        question: msg('Will animations work in PowerPoint?'),
        answer: msg('Many do, but transitions and animations PowerPoint doesn\'t have are replaced or dropped, and fonts may change. Play the copy through before you present it.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'odt',
    kind: 'odt',
    also: ['ods', 'odp'],
    title: msg('ODT Files: What They Are and How to Open Them'),
    seoTitle: msg('What Is an ODT File? How to Open or Convert It'),
    seoDescription: msg('What an ODT file is, how to open it in Word, Google Docs or LibreOffice on any device, and how to convert ODT, ODS or ODP files to PDF for free.'),
    intro: msg('Someone sent you a file ending in .odt, .ods or .odp. Here\'s what these OpenDocument files are, which apps open them, and how to turn one into a PDF.'),
    aboutHeading: msg('What is an ODT file?'),
    about: [
      msg('ODT (OpenDocument Text) is a document format from the OpenDocument standard, which is open for any app to use. It\'s the usual format of LibreOffice and OpenOffice, and Word and Google Docs can save in it too.'),
      msg('The same standard has .ods for spreadsheets and .odp for presentations. Most office apps open all three, though some formatting can change between apps.'),
    ],
    devicesHeading: msg('How to open an ODT file'),
    devices: [
      {
        device: msg('Windows'),
        steps: [
          msg('Microsoft Word opens .odt files, Excel opens .ods and PowerPoint opens .odp: double-click the file, or use File › Open.'),
          msg('Without Office, install LibreOffice, which is free, or convert the file to PDF below.'),
        ],
      },
      {
        device: msg('Mac'),
        steps: [
          msg('LibreOffice, which is free, and Microsoft Office open all three. TextEdit opens .odt documents with simple formatting.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Convert the file to PDF below to read it, or upload it to Google Drive and open it with Google Docs, Sheets or Slides.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Upload it to Google Drive and open it with Google Docs, Sheets or Slides, or convert it to PDF below.'),
        ],
      },
    ],
    convert: {
      to: '/pdf/from-document',
      title: msg('ODT to PDF'),
      accept: ['.odt', '.ods', '.odp', '.ott', '.ots', '.otp'],
      multiple: false,
      text: msg('Drop your .odt, .ods or .odp file here: it opens in Pages, ODT & RTF to PDF, ready to convert. The file is uploaded to be converted, and deleted afterwards.'),
    },
    problems: [
      {
        question: msg('Is ODT the same as DOCX?'),
        answer: msg('No. Both are document formats that most word processors open, but DOCX is Microsoft Word\'s own format and ODT is the OpenDocument standard. Moving between them can change some formatting.'),
      },
      {
        question: msg('How do I turn an ODT file into a Word document?'),
        answer: msg('Open it in Word or LibreOffice and save it as .docx. If you only need to read, print or send it, convert it to PDF here instead.'),
      },
      {
        question: msg('What are ODS and ODP files?'),
        answer: msg('ODS is the OpenDocument format for spreadsheets and ODP for presentations. Excel and Google Sheets open .ods files; PowerPoint and Google Slides open .odp files. The converter here takes both.'),
      },
      {
        question: msg('Why does it look different in Word?'),
        answer: msg('Each app supports the format a little differently, so fonts, spacing and some layouts can change. LibreOffice usually shows it as it was made; a PDF looks the same everywhere.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'rtf',
    kind: 'rtf',
    title: msg('RTF Files: What They Are and How to Open Them'),
    seoTitle: msg('What Is an RTF File? How to Open or Convert It'),
    seoDescription: msg('What an RTF (Rich Text Format) file is, which apps open it on Windows, Mac, iPhone and Android, and how to convert an RTF document to PDF for free.'),
    intro: msg('You have a file ending in .rtf, or it opened as a page of strange codes. Here\'s what RTF is, how to open it properly, and how to turn it into a PDF.'),
    aboutHeading: msg('What is an RTF file?'),
    about: [
      msg('RTF (Rich Text Format) is a document format Microsoft introduced in 1987. It\'s text with formatting codes for fonts, bold, colours, tables and pictures, and almost every word processor can read it.'),
      msg('Because it works nearly everywhere, apps and websites often use it to export documents. Microsoft stopped updating the format in 2008, so newer features stay in formats like DOCX.'),
    ],
    devicesHeading: msg('How to open an RTF file'),
    devices: [
      {
        device: msg('Windows'),
        steps: [
          msg('Microsoft Word and LibreOffice, which is free, open RTF files: double-click the file, or use File › Open.'),
          msg('WordPad also opened them, but it isn\'t included in recent versions of Windows 11.'),
        ],
      },
      {
        device: msg('Mac'),
        steps: [
          msg('TextEdit, which comes with every Mac, opens RTF files. Pages and Word open them too.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Pages opens RTF files. To just read one, convert it to PDF below.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Upload it to Google Drive and open it with Google Docs, or convert it to PDF below.'),
        ],
      },
    ],
    convert: {
      to: '/pdf/from-document',
      title: msg('RTF to PDF'),
      accept: ['.rtf'],
      multiple: false,
      text: msg('Drop your .rtf file here: it opens in Pages, ODT & RTF to PDF, ready to convert. The file is uploaded to be converted, and deleted afterwards.'),
    },
    problems: [
      {
        question: msg('Why do I see codes like {\\rtf1 instead of my document?'),
        answer: msg('The file was opened in a plain text editor, such as Notepad, which shows the formatting codes instead of using them. Open it in a word processor, or convert it to PDF.'),
      },
      {
        question: msg('How do I turn an RTF file into a Word document?'),
        answer: msg('Open it in Word or LibreOffice and save it as .docx.'),
      },
      {
        question: msg('What\'s the difference between RTF, DOCX and TXT?'),
        answer: msg('TXT is plain text with no formatting. RTF adds formatting and opens almost everywhere. DOCX is Word\'s newer format, with more features but fewer apps that open it fully.'),
      },
      {
        question: msg('Is it safe to open an RTF file?'),
        answer: msg('Like any document, an RTF file can carry harmful content, so only open ones you expected from people you trust. Converting it to PDF lets you read it without opening it in a word processor.'),
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'winmail-dat',
    kind: 'tnef',
    title: msg('Winmail.dat Files: What They Are and How to Open Them'),
    seoTitle: msg('How to Open a winmail.dat File (Free)'),
    seoDescription: msg('Got a winmail.dat file instead of your attachments? Find out why Outlook sends it, get the files inside for free in your browser, and how to stop it happening.'),
    intro: msg('An email arrived with a file called winmail.dat instead of the attachments you expected. Here\'s why it happens, how to get the files inside, and how the sender can stop it.'),
    aboutHeading: msg('What is a winmail.dat file?'),
    about: [
      msg('winmail.dat is how Outlook packs an email sent in its own Rich Text format: the attachments and the message\'s formatting go into one file, in a format called TNEF (Transport Neutral Encapsulation Format).'),
      msg('Outlook unpacks it without you noticing. Other email apps, such as Gmail or the Mail app on a phone, can\'t, so they show the whole package as winmail.dat. The files you were sent are inside, unharmed.'),
    ],
    devicesHeading: msg('How to open a winmail.dat file'),
    devices: [
      {
        device: msg('Windows and Mac'),
        steps: [
          msg('Save winmail.dat from the email, then drop it into the box above. The attachments inside are listed for you to download.'),
          msg('If you have Outlook, the original email usually opens there with its attachments.'),
        ],
      },
      {
        device: msg('iPhone and iPad'),
        steps: [
          msg('Save winmail.dat to the Files app, then open this page in Safari and pick the file in the box above.'),
        ],
      },
      {
        device: msg('Android'),
        steps: [
          msg('Download winmail.dat from the email, then open this page in your browser and pick the file in the box above.'),
        ],
      },
    ],
    convert: {
      to: '/office/winmail-dat-opener',
      title: msg('Winmail.dat Opener'),
      accept: ['*'],
      multiple: false,
      text: msg('Drop the winmail.dat file here: it opens in Winmail.dat Opener, which lists the attachments inside. The file is read in your browser and never uploaded.'),
    },
    problems: [
      {
        question: msg('Why did I get a winmail.dat file?'),
        answer: msg('The sender\'s Outlook sent the email in its own Rich Text format. Outlook reads it, but other email apps show everything Outlook packed inside as one file called winmail.dat, sometimes ATT00001.dat.'),
      },
      {
        question: msg('Is winmail.dat a virus?'),
        answer: msg('No, it\'s a normal Outlook file. But the attachments inside can be anything, so treat them like any other attachment: only open the ones you expected from people you trust.'),
      },
      {
        question: msg('I got ATT00001.dat. Is that the same?'),
        answer: msg('Sometimes. Some email systems use that name for the same kind of file, and sometimes it\'s just part of the message. Drop it in the box above: it tells you whether it\'s winmail data.'),
      },
      {
        question: msg('How do I stop getting winmail.dat files?'),
        answer: msg('Ask the sender to send emails to you in HTML or plain text format instead of Rich Text. The attachments then arrive as normal files.'),
      },
      {
        question: msg('The file has no attachments. Why?'),
        answer: msg('Some winmail.dat files only hold the message\'s formatting. If there\'s message text, you can still download it here.'),
      },
    ],
    updated: '2026-12-26',
  },
]

export function findOpenPage(slug: string): OpenPage | undefined {
  return openPages.find(page => page.slug === slug)
}

/** The page about a file like this one, if there is one: its kind, or its missing extension. */
export function openPageFor(found: { kind: FileKind, extension: string }): OpenPage | undefined {
  return openPages.find(page => page.kind === found.kind || page.also?.includes(found.kind)) ?? (found.extension ? undefined : openPages.find(page => page.kind === 'no-extension'))
}

/** Open Any File's pages, for the sitemap and pre-rendering. */
export const openPaths = ['/open', ...openPages.map(page => `/open/${page.slug}`)]
