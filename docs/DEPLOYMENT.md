# Deploying Filekit

Step-by-step setup for production: the domain at **Namecheap**, DNS and the portal on **Cloudflare**, and the APIs on **AWS Lambda** behind CloudFront.

```
                 ┌───────────────────────────── Cloudflare ─────────────────────────────┐
 Browser ──────► │ DNS for filekit.tools                                                 │
                 │   filekit.tools              → Cloudflare Pages (static portal)       │
                 │   api-ocr.filekit.tools      → CloudFront → Lambda filekit-api-ocr     │
                 │   api-convert.filekit.tools  → CloudFront → Lambda filekit-api-convert │
                 └───────────────────────────────────────────────────────────────────────┘
 Namecheap: only registers the domain; its nameservers point to Cloudflare.
```

Do the parts in order. Part 1 starts DNS propagation early, which can take a few hours.

**Contents**

0. [Before you start](#0-before-you-start)
1. [Namecheap → Cloudflare DNS](#1-namecheap--cloudflare-dns)
2. [AWS: run the APIs on Lambda](#2-aws-run-the-apis-on-lambda)
3. [AWS: api-ocr.filekit.tools and api-convert.filekit.tools](#3-aws-custom-api-domains)
4. [Cloudflare Pages: the portal on filekit.tools](#4-cloudflare-pages-the-portal)
5. [Final checks](#5-final-checks)
6. [Deploying updates](#6-deploying-updates)
7. [Troubleshooting](#7-troubleshooting)

---

## 0. Before you start

### Tools on your computer

| Tool | Check | Notes |
| --- | --- | --- |
| Docker Desktop | `docker version` | Must be running while you build images |
| AWS CLI v2 | `aws --version` | |
| uv, pnpm, Node.js, make | `make --version` | Same as for local development; run `make install` once |

Run the commands in this guide in **Git Bash** (in VS Code: Terminal → New Terminal → Git Bash). The `aws` commands with JSON need bash quoting; the `make` targets work in any shell.

### Values you will collect

Fill these in as you go; later steps use them.

| Value | Example | Where it comes from |
| --- | --- | --- |
| AWS account ID | `123456789012` | Step 0, AWS user |
| AWS region | `ap-southeast-1` | Your choice: the region closest to your users |
| api-ocr Function URL | `https://abc.lambda-url.ap-southeast-1.on.aws/` | Step 2.5 |
| api-convert Function URL | `https://def.lambda-url.ap-southeast-1.on.aws/` | Step 2.5 |
| api-ocr CloudFront domain | `dxxxxxxxxxxxxx.cloudfront.net` (yours is different) | Step 3.2 |
| api-convert CloudFront domain | `dyyyyyyyyyyyyy.cloudfront.net` (yours is different) | Step 3.2 |

### AWS user and permissions

Use an IAM user (not the root user) for daily work. Sign in **as root or an admin** once and give that user these permissions (IAM → Users → *your user* → Permissions → Add permissions):

**Attach policies directly:**

- `AmazonEC2ContainerRegistryPowerUser`: push Docker images
- `AWSLambda_FullAccess`: create and update functions
- `CloudFrontFullAccess`: custom API domains
- `AWSCertificateManagerFullAccess`: SSL certificates

**Create inline policy** (JSON), named `filekit-pass-lambda-role`. Without it, creating a function fails with `not authorized to perform: iam:PassRole`:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "iam:PassRole",
    "Resource": "arn:aws:iam::<ACCOUNT_ID>:role/filekit-lambda",
    "Condition": { "StringEquals": { "iam:PassedToService": "lambda.amazonaws.com" } }
  }]
}
```

Then, on your computer:

```bash
aws configure                     # access key of that user, default region, output: json
aws sts get-caller-identity       # shows the account ID and user
```

### Budget alert (do this now)

Billing and Cost Management → **Budgets** → Create budget → *Monthly cost budget* → e.g. **10 USD** → your email. AWS emails you at 85% and 100%, and when the forecast goes over.

### Cloudflare account

Sign up at https://dash.cloudflare.com (the Free plan is enough).

---

## 1. Namecheap → Cloudflare DNS

Cloudflare will answer DNS for filekit.tools, so every record (the portal, the APIs, certificate checks) is managed in one place: **the Cloudflare dashboard**. After this part, DNS records added at Namecheap are ignored.

1. **Cloudflare:** Account home → **Add a domain** → `filekit.tools` → *Quick scan for DNS records* → choose the **Free** plan.
2. Cloudflare shows **two nameservers**, e.g. `ada.ns.cloudflare.com` and `bob.ns.cloudflare.com`.
3. **Namecheap:** Domain List → filekit.tools → **Manage**:
   - If **DNSSEC** is on (Advanced DNS tab), turn it **off** first. Otherwise the domain stops resolving during the switch.
   - **Nameservers:** choose **Custom DNS**, paste the two Cloudflare nameservers, click the green ✓.
4. Back in Cloudflare, click **Check nameservers**. The domain becomes **Active** within minutes to a few hours, and Cloudflare emails you.
5. **Cloudflare → SSL/TLS → Edge Certificates:** turn on **Always Use HTTPS**.

> Namecheap's PremiumDNS is not used once the nameservers point to Cloudflare. You can turn off its auto-renewal.

You can continue with Part 2 while you wait.

---

## 2. AWS: run the APIs on Lambda

Set these once per terminal (replace with your values):

```bash
export AWS_ACCOUNT_ID=123456789012
export AWS_REGION=ap-southeast-1
export REG=$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com
export ROLE=arn:aws:iam::$AWS_ACCOUNT_ID:role/filekit-lambda
```

### 2.1 Image repositories and images

From the repo root, with Docker Desktop running:

```bash
make ecr-repos     # creates the api-convert and api-ocr repositories
make push          # builds both images for Lambda (linux/amd64) and pushes them
```

The first api-ocr build takes a few minutes (OCR models and ONNX Runtime).

### 2.2 Role for the functions

Lets the functions write logs to CloudWatch:

```bash
aws iam create-role --role-name filekit-lambda \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam attach-role-policy --role-name filekit-lambda \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
```

If your user can't create roles: IAM → Roles → Create role → AWS service → **Lambda** → tick `AWSLambdaBasicExecutionRole` → name it `filekit-lambda`.

### 2.3 Create the functions

```bash
aws lambda create-function --function-name filekit-api-ocr --package-type Image \
  --code ImageUri=$REG/api-ocr:latest --role $ROLE --architectures x86_64 \
  --memory-size 2048 --timeout 120 --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev,http://localhost:8000","OCR_PDF_MAX_PAGES":"10"}}'

aws lambda create-function --function-name filekit-api-convert --package-type Image \
  --code ImageUri=$REG/api-convert:latest --role $ROLE --architectures x86_64 \
  --memory-size 512 --timeout 30 --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev,http://localhost:8000"}}'
```

- **Memory:** OCR is CPU-heavy and Lambda's CPU grows with memory, so 2 GB keeps OCR fast.
- **CORS_ALLOW_ORIGINS:** the sites allowed to call the API. `http://localhost:8000` lets your local portal use the live APIs; remove it later if you like. Always use the JSON form shown: in the short `Variables={...}` form, a comma starts a new variable.

### 2.4 Concurrency (optional)

New AWS accounts can run only 10 functions at once in total, and can't reserve any of it (`decreases account's UnreservedConcurrentExecution below its minimum value of [10]`). That limit already caps cost, so skip this step for now. When you have more traffic, ask for more in **Service Quotas → AWS Lambda → Concurrent executions**, then cap each function:

```bash
aws lambda put-function-concurrency --function-name filekit-api-ocr --reserved-concurrent-executions 10
```

### 2.5 Function URLs

In the **Lambda console**, for each function: Configuration → **Function URL** → Create:

- Auth type: **NONE**
- **Configure cross-origin resource sharing (CORS): leave off.** FastAPI already sends CORS headers, and doubled headers make browsers reject the response.

Copy both URLs into your table.

### 2.6 Test

```bash
curl https://<ocr-function-url>/health
curl https://<convert-function-url>/health
curl -F "file=@some-image.png;type=image/png" https://<ocr-function-url>/image/extract-text
```

The first call takes 5–10 s (a cold start while the image loads); calls after that are fast.

---

## 3. AWS: custom API domains

Function URLs can't use your own domain directly, so a **CloudFront** distribution sits in front of each one and holds the certificate.

### 3.1 Certificate (AWS Certificate Manager)

1. Open **Certificate Manager** and switch the region (top right) to **US East (N. Virginia) us-east-1**. CloudFront only uses certificates from there.
2. **Request** → *Request a public certificate* → domain names:
   - `api-ocr.filekit.tools`
   - `api-convert.filekit.tools`
3. Validation method: **DNS validation** → Request.
4. Open the certificate. Each domain shows a **CNAME name** and **CNAME value**. Add both to **Cloudflare** → filekit.tools → **DNS → Records → Add record**:

   | Type | Name | Target | Proxy status |
   | --- | --- | --- | --- |
   | CNAME | `_1a2b3c….api-ocr` (the CNAME name; Cloudflare accepts it with or without `.filekit.tools`) | `_4d5e6f….acm-validations.aws` | **DNS only** (grey cloud) |
   | CNAME | `_7a8b9c….api-convert` | `_0d1e2f….acm-validations.aws` | **DNS only** |

5. Wait until the certificate shows **Issued** (usually 5–30 minutes). Keep these records: AWS uses them to renew the certificate automatically.

### 3.2 CloudFront distributions

Create one distribution per API in the **CloudFront** console → **Create distribution**. If the console offers pricing plans, either *Pay as you go* or the *Free* flat-rate plan works for this traffic. Use these settings (names can differ slightly between console versions):

| Setting | api-ocr | api-convert |
| --- | --- | --- |
| Origin domain | Function URL host only, e.g. `abc.lambda-url.ap-southeast-1.on.aws` (no `https://`, no `/`) | its Function URL host |
| Origin protocol | HTTPS only | HTTPS only |
| Origin response timeout | **60** s | 30 s |
| Viewer protocol policy | Redirect HTTP to HTTPS | same |
| Allowed HTTP methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** | same |
| Cache policy | **CachingDisabled** | same |
| Origin request policy | **AllViewerExceptHostHeader** | same |
| Web Application Firewall | Don't enable (extra cost) | same |
| Alternate domain name (CNAME) | `api-ocr.filekit.tools` | `api-convert.filekit.tools` |
| Custom SSL certificate | the certificate from 3.1 | same |

**AllViewerExceptHostHeader is required:** Function URLs reject requests that carry another host name (`403 Forbidden`). It still forwards the `Origin` header, which CORS needs.

Wait until each shows **Deployed**, then copy its **Domain name** from the CloudFront list (like `dxxxxxxxxxxxxx.cloudfront.net`; yours is different). Don't copy example values from this guide into DNS: an address that belongs to someone else's distribution makes CloudFront reject your domain.

### 3.3 DNS records for the APIs

Cloudflare → DNS → Records → Add record:

| Type | Name | Target | Proxy status |
| --- | --- | --- | --- |
| CNAME | `api-ocr` | *your api-ocr distribution domain* | **DNS only** (grey cloud) |
| CNAME | `api-convert` | *your api-convert distribution domain* | **DNS only** (grey cloud) |

Use **DNS only**: CloudFront already provides HTTPS and a CDN, and putting Cloudflare's proxy in front of it causes certificate and redirect errors.

### 3.4 Test

```bash
curl https://api-ocr.filekit.tools/health
curl https://api-convert.filekit.tools/health
```

---

## 4. Cloudflare Pages: the portal

The portal is a static site (HTML and JavaScript): the browser calls the APIs directly. The API addresses are built into the files, so they are set at build time.

### 4.1 Sign in to Cloudflare from the terminal (once)

```bash
pnpm dlx wrangler login
```

### 4.2 Build and upload

Keep the command on one line (PowerShell and cmd don't understand `\` line breaks):

```bash
make portal-deploy API_OCR_URL=https://api-ocr.filekit.tools API_CONVERT_URL=https://api-convert.filekit.tools
```

- The first run asks to create the Pages project `filekit`: answer yes. Production branch: `main`.
- The site goes live at **https://filekit.pages.dev**. If that name is taken, Cloudflare adds a suffix (e.g. `filekit-abc.pages.dev`); then add that address to `CORS_ALLOW_ORIGINS` (see [Changing environment variables](#changing-environment-variables)).

### 4.3 Custom domain

Cloudflare → **Workers & Pages** → **filekit** → **Custom domains** → Set up a custom domain:

1. `filekit.tools` → Continue → Activate domain. Cloudflare creates the DNS record and the certificate itself; it's active within minutes.
2. Optional, `www.filekit.tools`:
   - Add it as a second custom domain the same way.
   - Then redirect it: **Rules → Redirect Rules** → Create rule → *Redirect from WWW to root* template (or: when hostname equals `www.filekit.tools`, redirect to `https://filekit.tools${path}`, 301, preserve query string).

---

## 5. Final checks

1. Open https://filekit.tools and try every tool with a small file.
2. Open https://filekit.tools/sitemap.xml and https://filekit.tools/robots.txt; the URLs inside should use `https://filekit.tools`.
3. Press **F12 → Console** while using a tool: there should be no red CORS or network errors.
4. Share https://filekit.tools in a chat app: the preview shows the Filekit image and description.
5. **Search engines:** add the site in [Google Search Console](https://search.google.com/search-console) (domain property; verify with the TXT record it gives you, added in Cloudflare DNS) and submit `https://filekit.tools/sitemap.xml`. Do the same in [Bing Webmaster Tools](https://www.bing.com/webmasters), which can import from Google.

---

## 6. Deploying updates

```bash
make deploy                 # rebuild and update both Lambda functions
make deploy-api-ocr         # or only one
make portal-deploy API_OCR_URL=https://api-ocr.filekit.tools API_CONVERT_URL=https://api-convert.filekit.tools
```

`make deploy` and `make push` need `AWS_ACCOUNT_ID` and `AWS_REGION`: either the `export` lines from Part 2, or pass them: `make deploy AWS_ACCOUNT_ID=... AWS_REGION=...`.

### Changing environment variables

`update-function-configuration --environment` **replaces all** of a function's variables, so always send the complete set:

```bash
aws lambda update-function-configuration --function-name filekit-api-ocr --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev","OCR_PDF_MAX_PAGES":"10"}}'
```

Or edit them in the console: Lambda → function → Configuration → Environment variables.

---

## 7. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `not authorized to perform: iam:PassRole` | Your user lacks the inline policy from [Part 0](#aws-user-and-permissions). Add it as root or an admin. |
| `not authorized to perform: iam:PutUserPolicy` | A user can't give itself permissions. Sign in as root or an admin. |
| `image manifest media type ... is not supported` | The image was built without `--provenance=false`. Use `make push`, not a plain `docker build`. |
| `decreases account's UnreservedConcurrentExecution below its minimum value of [10]` | New-account limit; skip reserved concurrency (see 2.4). |
| `'NUXT_PUBLIC_SITE_URL' is not recognized ...` | An old Makefile; update it. Current targets work in cmd, PowerShell and bash. |
| Browser console: *blocked by CORS policy* | The site's address is missing from `CORS_ALLOW_ORIGINS` (exact match, with `https://`, no trailing `/`), or CORS is *also* enabled on the Function URL; turn that off. |
| `403 Forbidden` from api-ocr.filekit.tools | The CloudFront origin request policy isn't **AllViewerExceptHostHeader**. |
| `504 Gateway Timeout` on large PDFs | CloudFront waits 60 s at most. Lower `OCR_PDF_MAX_PAGES`, or ask AWS Support for a longer origin timeout (up to 180 s). |
| *includes an incorrectly configured DNS record that points to another CloudFront distribution* | The api-* CNAME points to a different distribution (e.g. an example value). Delete the record, save the distribution, then add the CNAME with your distribution's own domain. |
| Certificate isn't offered in CloudFront | It was requested outside **us-east-1**, or isn't *Issued* yet. |
| `ERR_TOO_MANY_REDIRECTS` or SSL errors on api-* domains | Those Cloudflare records are proxied (orange cloud). Set them to **DNS only**. |
| `Request Entity Too Large` / 413 | Lambda accepts at most 6 MB per request; the portal keeps uploads under 4 MB. |
| The site still calls the old API address | The API URLs are built in: run `make portal-deploy` again with the new URLs. |
| Slow first request | A cold start (5–10 s for api-ocr after a quiet period). It's normal. |

**Logs:** CloudWatch → Log groups → `/aws/lambda/filekit-api-ocr` (or `-api-convert`), or live in the terminal:

```bash
aws logs tail /aws/lambda/filekit-api-ocr --follow --region $AWS_REGION
```
