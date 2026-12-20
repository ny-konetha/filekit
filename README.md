# Filekit

Simple tools for your files. Monorepo with Python APIs (FastAPI, deployed to AWS Lambda as container images) and a Nuxt 3 frontend.

```
apps/
  portal/        Nuxt frontend (menus: Image, later PDF / Video / Audio)
  api-ocr/       OCR workloads (image → text, image → text PDF, scanned PDF → text, image/PDF → Excel, background removal)
  api-convert/   Lightweight conversions (PDF → text, images → PDF, merge, split, compress, protect and unlock PDFs)
packages/
  common/        Shared Python code for the APIs (filekit-common)
```

| Project | Purpose | Local port |
| --- | --- | --- |
| [api-convert](#api-convert) | Lightweight file conversions | 3000 |
| [api-ocr](#api-ocr) | Text recognition with OCR models | 3001 |
| [portal](#portal) | Web frontend | 8000 |
| [packages/common](#packagescommon) | Shared API code | – |

`apps/api` is an unused placeholder.

### Where does a new tool go?

APIs are split by **what they need to run**, not by file type. The portal's menus are independent of this split; any page can call any API.

| If the tool needs… | Put it in | Examples |
| --- | --- | --- |
| Nothing a browser can't do (canvas, small JS libraries) | the portal only, no API | image compress, resize, convert (incl. HEIC), PDF → images, organize, edit, sign and redact PDFs |
| OCR models (ONNX Runtime, OpenCV) | `api-ocr` | image → text, scanned PDF → text |
| Only light libraries (Pillow, pypdf, pdfplumber) | `api-convert` | PDF → text, image → PDF, merge, split, compress |
| LibreOffice | `api-office` | Word, PowerPoint and Excel → PDF |
| A heavy new dependency (ffmpeg, a speech model) | a new `apps/api-<name>` | `api-media` (video/audio), `api-transcribe` (speech → text) |

Inside a service, group routes by file type: `app/routers/image.py` serves `/image/...`, `app/routers/pdf.py` serves `/pdf/...`.

---

## Prerequisites

- [uv](https://docs.astral.sh/uv/) (Python 3.12+)
- [pnpm](https://pnpm.io/) and Node.js
- GNU Make (optional: shortcuts for the commands below)
- Docker (only to build images)
- AWS CLI (only to deploy)

## Install

From the repo root:

```bash
make install
# or:
uv sync --all-packages   # Python deps for every API, into the root .venv
pnpm install             # Node deps for the portal
```

All commands below are run from the **repo root**.

To put Filekit online (Namecheap domain, Cloudflare DNS and Pages, AWS Lambda), follow **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Run everything

```bash
make dev    # api-convert :3000, api-ocr :3001, api-office :3002 (in Docker), portal :8000
```

Then open http://localhost:8000.

---

## api-convert

Lightweight conversions that need no ML models.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| POST | `/pdf/extract-text` | Upload a digital PDF in the `file` form field; returns text per page |
| POST | `/image/to-pdf` | Upload images in `files` (repeat the field; order = page order) and optional `page_size` (`fit`, `a4`, `letter`); returns the PDF file |
| POST | `/pdf/merge` | Upload 2–20 PDFs in `files` (repeat the field, in order); returns `merged.pdf`. Bookmarks are kept; password-protected PDFs are rejected |
| POST | `/pdf/split` | Upload a PDF in `file`, with `mode`: `each` (every page, as a ZIP of PDFs), `ranges` (each range in `ranges`, e.g. `1-3, 5, 8-`, as a ZIP of PDFs) or `extract` (the pages in `ranges` as one PDF) |
| POST | `/pdf/compress` | Upload a PDF in `file`, with `level`: `recommended` (images to 150 DPI, JPEG quality 70), `strong` (96 DPI, quality 50) or `lossless` (no image changes). Returns the original if it can't be made smaller |
| POST | `/pdf/protect` | Upload a PDF in `file` with `password`, and optional `allow_print`, `allow_copy`, `allow_edit` (default `true`); returns the PDF encrypted with AES-256 |
| POST | `/pdf/unlock` | Upload a PDF in `file`, with `password` if it needs one to open; returns the PDF without password or restrictions |

### Run locally

```bash
make api-convert
# or:
uv run --package api-convert uvicorn app.main:app --app-dir apps/api-convert --reload --port 3000
```

```bash
curl -F "file=@sample.pdf;type=application/pdf" http://localhost:3000/pdf/extract-text
curl -F "files=@page1.jpg;type=image/jpeg" -F "files=@page2.png;type=image/png" -F "page_size=a4" \
  http://localhost:3000/image/to-pdf -o out.pdf
```

Interactive docs: http://localhost:3000/docs

### Build and deploy

```bash
make build-api-convert
make push-api-convert AWS_ACCOUNT_ID=<account-id> AWS_REGION=<region>
```

Images to PDF uses [img2pdf](https://gitlab.mister-muffin.de/josch/img2pdf): JPEGs are embedded without re-encoding and other formats losslessly, EXIF rotation is applied, and on A4/Letter each image is fitted inside a 0.5 in margin with the page turned landscape for landscape images. Up to 30 images per request.

`/image/to-pdf` returns binary data. Mangum base64-encodes it for Lambda automatically; behind an API Gateway **REST** API, also add `application/pdf` (or `*/*`) to its binary media types. HTTP APIs and Lambda function URLs need no extra setup.

---

## api-ocr

Text recognition with [RapidOCR](https://github.com/RapidAI/RapidOCR) (ONNX Runtime). The bundled models read **English and Chinese**. `/image/extract-text` and `/image/to-text-pdf` also read **Khmer**, with the recogniser of [anaksor-ocr](https://huggingface.co/Sokheng/anaksor-ocr) (Apache-2.0, 80 MB) on the lines RapidOCR finds. The language is found automatically: when RapidOCR's model is unsure of some lines, the Khmer model looks at a few of them ([language.py](apps/api-ocr/app/language.py)).

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| POST | `/image/extract-text` | Upload an image (PNG, JPEG, BMP, TIFF, WebP) in the `file` form field, and optional `language` (`auto`, the default; `en-zh`: English and Chinese; `km`: Khmer and English); returns full text, the `language` it was read in, plus each line with confidence and bounding box |
| POST | `/image/to-text-pdf` | Upload images in `files` (repeat the field; order = page order), optional `layout` (`original`, `flow`), `language` (`auto`, the default; `en-zh`: English and Chinese; `km`: Khmer and English) and `page_size` (`a4`, `letter`); OCRs them and returns a PDF of real, selectable text (no images) |
| POST | `/image/to-excel` | Upload images in `files` (repeat the field); returns an Excel workbook (`.xlsx`) of their tables, one sheet per image |
| POST | `/image/to-word` | Upload images in `files` (repeat the field, up to 10); returns an editable Word document (`.docx`), one page per image |
| POST | `/image/background-mask` | Upload a photo in the `file` form field; returns a PNG mask of the same size, opaque on the subject and transparent elsewhere (the portal cuts out the photo itself) |
| POST | `/pdf/extract-text` | Upload a PDF in the `file` form field; OCRs every page (works on scanned PDFs) and returns full text plus per-page text and lines |
| POST | `/pdf/to-excel` | Upload a PDF in the `file` form field; returns an Excel workbook of its tables, one sheet per page (works on scanned PDFs) |
| POST | `/pdf/to-word` | Upload a PDF in the `file` form field; returns an editable Word document (`.docx`) with its text, formatting and tables (up to 50 text pages, or 10 scanned pages) |

Background removal uses ISNet from [DIS](https://github.com/xuebinqin/DIS) (Apache-2.0), a 170 MB model. [get_model.py](apps/api-ocr/get_model.py) downloads it and the Khmer model once and checks their SHA-256; `make api-ocr`, `make test` and the Docker build run it. It's loaded on first use and needs about 1 GB of memory while it works.

### Run locally

```bash
make api-ocr
# or:
uv run --package api-ocr uvicorn app.main:app --app-dir apps/api-ocr --reload --port 3001
```

```bash
curl -F "file=@sample.png;type=image/png" http://localhost:3001/image/extract-text
curl -F "file=@scan.pdf;type=application/pdf" http://localhost:3001/pdf/extract-text
curl -F "files=@scan.png;type=image/png" -F "layout=original" http://localhost:3001/image/to-text-pdf -o text.pdf
```

Interactive docs: http://localhost:3001/docs

### Build and deploy

```bash
make build-api-ocr
make push-api-ocr AWS_ACCOUNT_ID=<account-id> AWS_REGION=<region>
```

The image installs `opencv-python-headless` in place of `opencv-python`, because the Lambda base image lacks `libGL`. Recommended Lambda memory: 1–1.5 GB.

PDF pages are rendered at 200 DPI with [pypdfium2](https://github.com/pypdfium2-team/pypdfium2) and OCR'd one at a time (about 1–3 s per page). Password-protected PDFs are rejected. For PDFs that already have selectable text, `api-convert`'s `/pdf/extract-text` is faster and exact.

**Image to text PDF** has two layouts:

- `original` (default) redraws each OCR line where it was in the image: same position, font size, bold/regular weight and colour, stretched to its original width so alignment holds. Shaded areas (e.g. table header rows, zebra rows) and ruling lines (table borders, underlines) are detected with OpenCV and redrawn as vector shapes. A dark frame around the page (a screenshot border) is cropped away and slightly tilted photos are straightened first.
- `flow` rebuilds plain text with [ReportLab](https://www.reportlab.com/): taller lines become headings, vertical gaps split paragraphs, wrapped prose is joined back together, and lists and multi-column rows keep their line breaks.

Both start a new page per image and skip images without text. Latin text uses Helvetica, Chinese uses ReportLab's built-in STSong-Light font, and Khmer uses Battambang ([app/fonts](apps/api-ocr/app/fonts), SIL Open Font License), with HarfBuzz placing its stacked letters. Pictures and logos are not included, and fonts are approximated with Helvetica. Up to 10 images per request. Like `api-convert`'s `/image/to-pdf`, it returns binary data (see the API Gateway note there).

**Image or PDF to Excel** uses the same layout analysis as the `original` text PDF. Lines are split into cells at wide gaps and table borders, cells at the same height form rows, and neighbouring rows with several cells are lined up into columns. One spreadsheet row is written per text row:

- Numbers become real numbers: `1,221.00`, `$45,300.50` and `12%` keep their formats.
- Text that only looks numeric stays text: IDs and phone numbers with leading zeros, dates, and comma decimals like `100,00`.
- Bold, text colours and cell shading are copied.

PDFs are always read with OCR, so digital and scanned PDFs work the same way.

All OCR routes restore word spaces the recogniser drops (e.g. "JaneDoe" → "Jane Doe") by checking for gaps in the ink between letters.

| Variable | Default | Description |
| --- | --- | --- |
| `OCR_PDF_MAX_PAGES` | `10` | Maximum pages per PDF; longer PDFs get a 400. Keep requests under API Gateway's 29 s limit |

---

## api-office

Office documents to PDF with [LibreOffice](https://www.libreoffice.org/).

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| POST | `/word/to-pdf` | Upload a `.docx` or `.doc` in the `file` form field; returns the PDF |
| POST | `/powerpoint/to-pdf` | Upload a `.pptx`, `.ppt`, `.ppsx` or `.pps` in the `file` form field; returns a PDF with one page per slide, without hidden slides and notes |
| POST | `/excel/to-pdf` | Upload a `.xlsx`, `.xlsm` or `.xls` in the `file` form field; returns the visible sheets as a PDF. `layout`: `fit` (default) makes all columns fit on the page, `original` uses the file's print settings |

LibreOffice and the fonts are only in the Docker image, so it runs from there (port 3002):

```bash
make api-office        # build the image and run it
make test-api-office   # all its tests, inside the image; plain pytest skips those that convert documents
```

On Windows, Docker Desktop sometimes loses the start of a reply on its way to Chrome, and the page says it couldn't reach the service. It only happens locally: convert again.

```bash
curl -F "file=@letter.docx" http://localhost:3002/word/to-pdf -o letter.pdf
```

**Fonts:** Office's own fonts can't be included. Free ones with the same letter widths stand in for Calibri, Cambria, Arial, Times New Roman and Courier New; `fonts.conf` maps more, and Noto fonts cover most languages.

**Safety:** documents can ask for other files, web addresses or macros. `app/office_convert.py` explains what is refused or switched off. Keep those checks when adding formats, and give each format its own import filter and tests.

---

## portal

Nuxt 3 frontend with Tailwind and shadcn-vue.

The image compress, resize and convert tools run entirely in the browser (`lib/imageProcess.ts`, `components/ImageBrowserTool.vue`): images are never uploaded and no API is called. HEIC is decoded with `heic-to` (~3 MB, loaded only when a HEIC file is processed); "Download all" zips with `fflate`.

PDF → images renders pages with pdf.js (`lib/pdfRender.ts`), loaded on use. Its data files (character maps, standard fonts, wasm decoders, colour profiles) are copied from `pdfjs-dist` at build time and served from `/pdfjs/<version>/` (see `nuxt.config.ts`).

Organize PDF, Rotate PDF and Delete PDF Pages share `components/PdfOrganizer.vue`: pdf.js draws the thumbnails, SortableJS handles drag and drop (touch included), and `pdf-lib` copies the pages into the new PDF (`lib/pdfOrganize.ts`).

### Run locally

```bash
make portal    # or: pnpm --filter portal dev
```

Open http://localhost:8000

### Configuration

The browser calls the APIs directly. Their base URLs default to the local ports; override them in production:

| Variable | Default |
| --- | --- |
| `NUXT_PUBLIC_API_OCR_URL` | `http://localhost:3001` |
| `NUXT_PUBLIC_API_CONVERT_URL` | `http://localhost:3000` |
| `NUXT_PUBLIC_API_OFFICE_URL` | `http://localhost:3002` |
| `NUXT_PUBLIC_SITE_URL` | `https://filekit.tools` (the portal's own address; set it **at build time**) |

### SEO

- Each page sets its title, description, canonical URL, sharing preview (Open Graph and X cards, image `public/og-image.png`) and schema.org structured data (`WebApplication` and breadcrumbs for tools, `WebSite` and `Organization` for the home page), all rendered on the server.
- `/sitemap.xml` and `/robots.txt` are generated from the tool list and pre-rendered during the build, using `NUXT_PUBLIC_SITE_URL`.
- `public/site.webmanifest` and the icons in `public/` let people install the site on a phone's home screen.

After deploying, submit `https://filekit.tools/sitemap.xml` in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters).

### Adding a menu or tool

1. Add the tool to `apps/portal/lib/tools.ts`: its path, `group`, title, short description, `keywords` (other words people use for it, for the search box), and the search result title and description. It then appears on the home page, in the footer, the search and the sitemap.
2. Give it an icon in `TOOL_ICONS` and a place in `MENUS` in `apps/portal/lib/navigation.ts` (navbar and mobile menu). A new menu (e.g. Video) also goes in `GROUPS` there and in `ToolGroup` in `tools.ts`.
3. Create the page under `apps/portal/pages/`, e.g. `pages/pdf/extract-text.vue`, and call `useToolSeo('/pdf/extract-text')` in it.

### Languages

English pages are at `/pdf/merge`, Spanish ones at `/es/pdf/merge`, both from the same page files. Text is written in English where it's used, as `t('Merge PDFs')`, or `msg('…')` for text defined outside a component (see `apps/portal/lib/i18n.ts`). The Spanish is in `apps/portal/locales/es/`, looked up by the English text, so changing English text means changing its key there too. `pnpm --filter portal test` fails for any text that isn't marked or translated.

To add a language: add it to `LOCALES` in `lib/i18n.ts`, create its folder in `locales/`, and list it in `locales/index.ts`. The pages, sitemap and language links follow.

### Build

```bash
make portal-build    # or: pnpm --filter portal build
pnpm --filter portal preview
```

Output goes to `apps/portal/.output/`.

### Deploy to Cloudflare Pages

The portal is deployed as a static site: the browser calls the APIs directly, so no server is needed. The API URLs and `SITE_URL` are built into the files, so rebuild after changing them.

First time:

```bash
pnpm dlx wrangler login    # opens the browser to sign in to Cloudflare
```

Every deploy:

```bash
make portal-deploy   API_OCR_URL=https://<id>.lambda-url.<region>.on.aws   API_CONVERT_URL=https://<id>.lambda-url.<region>.on.aws   API_OFFICE_URL=https://<id>.lambda-url.<region>.on.aws
```

The first deploy creates the `filekit` Pages project, served at `https://filekit.pages.dev`. Then, in the Cloudflare dashboard, add the custom domain under Workers & Pages → filekit → Custom domains. `public/_headers` sets security headers and long-term caching for build files.

Both APIs must allow the site's origin: set `CORS_ALLOW_ORIGINS=https://filekit.tools,https://filekit.pages.dev` on the Lambda functions.

---

## packages/common

`filekit-common`, the shared code every API uses:

- `create_app(service_name, title)`: FastAPI app with CORS, the protections, large-file support, `GET /health` and `POST /uploads`
- `create_handler(app)`: AWS Lambda handler (Mangum)
- `read_upload(file, allowed_types, kind)`: reads an upload (from S3 too, for large files), returning 400 for wrong types or empty files

A service depends on it in its `pyproject.toml`:

```toml
dependencies = ["filekit-common", ...]

[tool.uv.sources]
filekit-common = { workspace = true }
```

### Environment variables (all APIs)

| Variable | Default | Description |
| --- | --- | --- |
| `CORS_ALLOW_ORIGINS` | `*` | Comma-separated allowed origins, e.g. `https://filekit.tools` |
| `ORIGIN_SECRET` | none | If set, requests must carry it in the `X-Origin-Verify` header (CloudFront adds it); others get 403 |
| `RATE_LIMIT_TABLE` | none | If set, the DynamoDB table counting requests per visitor; over the limit gets 429 |
| `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_PER_HOUR` | `20` / `300` | Tool requests (POST) allowed per visitor |
| `UPLOAD_BUCKET` | none | The S3 bucket for files and results over 4 MB. Needed on Lambda; locally the portal sends every file directly |
| `MAX_UPLOAD_MB` | `50` | With `UPLOAD_BUCKET`: the most one tool call takes, all files together |

Setup: [docs/DEPLOYMENT.md, Parts 6 and 7](docs/DEPLOYMENT.md#6-protect-the-apis).

### Large files

Files over 4 MB don't fit in a Lambda request, so the portal uploads them to S3 first:

1. `POST /uploads` with `{"files": [{"name": "a.pdf", "size": 5000000}]}` returns a presigned S3 form (`url`, `fields`) and a `key` per file.
2. The browser posts each file to its form.
3. The tool call sends, in place of each file, a part with content type `application/x-filekit-upload` and body `{"key": "uploads/...", "type": "application/pdf"}`.

A result over 4 MB comes back as `{"url", "filename", "size"}` with content type `application/vnd.filekit.result+json`; the browser downloads the file from `url`, which works for 15 minutes. `postFiles()` in `apps/portal/lib/api.ts` does all of this.

---

## Adding a new API service

1. Copy `apps/api-convert` to `apps/api-<name>` and change `name` in its `pyproject.toml` (the workspace picks up `apps/api-*` automatically).
2. Replace the routers and dependencies, then run `uv sync --all-packages`.
3. In its `Dockerfile`, replace `api-convert` with the new name.
4. Add it to `APIS` in the `Makefile`, plus a run target with a free port.

## Build and deploy all APIs

Images are built from the repo root, because they include `packages/common` and the shared `uv.lock`:

```bash
make build                                                   # all API images
make push AWS_ACCOUNT_ID=<account-id> AWS_REGION=<region>    # log in to ECR, build, tag, push
```

Each API needs its own ECR repository (`api-convert`, `api-ocr`, `api-office`). The Lambda handler is `app.main.handler` for every API.

## Lint

```bash
make lint    # ruff on apps/ and packages/
```

## Tests

```bash
make test       # pytest: packages/common, then each API (they each have an `app` package, so separate runs)
make test-api-office  # api-office in its Docker image, LibreOffice included
make typecheck  # vue-tsc on the portal
make check      # lint + test + typecheck
```

- `packages/common/tests`: the protections (origin secret, rate limits) and large files through S3, against [moto](https://github.com/getmoto/moto) in place of AWS
- `apps/api-convert/tests`: merge, split, text, compress, protect and unlock, on PDFs made in the tests
- `apps/api-ocr/tests`: OCR, PDF/Image to Word and to Excel, on a report PDF made with reportlab (and its scan), and background removal; about 30 seconds

GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs the same checks, and builds the portal, on every push to `main` and every pull request.
