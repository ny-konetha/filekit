# Deploying Filekit

Step-by-step setup for production: the domain at **Namecheap**, DNS and the portal on **Cloudflare**, and the APIs on **AWS Lambda** behind CloudFront.

```
                 ┌───────────────────────────── Cloudflare ─────────────────────────────┐
 Browser ──────► │ DNS for filekit.tools                                                 │
                 │   filekit.tools              → Cloudflare Pages (static portal)       │
                 │   api-ocr.filekit.tools      → CloudFront → Lambda filekit-api-ocr     │
                 │   api-convert.filekit.tools  → CloudFront → Lambda filekit-api-convert │
                 │   api-office.filekit.tools   → CloudFront → Lambda filekit-api-office  │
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
6. [Protect the APIs](#6-protect-the-apis)
7. [Large files (S3)](#7-large-files-s3)
8. [Word to PDF (api-office)](#8-word-to-pdf-api-office)
9. [Deploying updates](#9-deploying-updates)
10. [Troubleshooting](#10-troubleshooting)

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
make portal-deploy API_OCR_URL=https://api-ocr.filekit.tools API_CONVERT_URL=https://api-convert.filekit.tools API_OFFICE_URL=https://api-office.filekit.tools
```

- Word to PDF works once you've done [Part 8](#8-word-to-pdf-api-office).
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

## 6. Protect the APIs

Two protections, both in the shared code (`packages/common/src/filekit_common/protection.py`) and both off until you configure them:

- **Only CloudFront may call the functions.** CloudFront adds a secret header to every request; the APIs reject requests without it (403). This closes the back door of calling the Lambda Function URL directly, which would skip everything else.
- **Each visitor gets a limited number of requests** per minute and per hour (429 "Please wait a minute" when over). Visitors are counted in a small DynamoDB table by a hash of their IP address; counters delete themselves after an hour. At Filekit's traffic this costs a fraction of a cent a month.

Do the steps **in this order**: the header must reach the functions before they start requiring it.

### 6.1 Rate limit table (DynamoDB)

```bash
aws dynamodb create-table --table-name filekit-rate-limits --region $AWS_REGION \
  --attribute-definitions AttributeName=pk,AttributeType=S --key-schema AttributeName=pk,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
aws dynamodb wait table-exists --table-name filekit-rate-limits --region $AWS_REGION
aws dynamodb update-time-to-live --table-name filekit-rate-limits --region $AWS_REGION \
  --time-to-live-specification Enabled=true,AttributeName=expires
```

### 6.2 Let the functions use the table

Add an inline policy to the `filekit-lambda` role:

```bash
aws iam put-role-policy --role-name filekit-lambda --policy-name filekit-rate-limits \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"dynamodb:UpdateItem\",\"Resource\":\"arn:aws:dynamodb:$AWS_REGION:$AWS_ACCOUNT_ID:table/filekit-rate-limits\"}]}"
```

If your user isn't allowed to (`AccessDenied`), do it in the console as root or an admin: IAM → Roles → `filekit-lambda` → Add permissions → Create inline policy → JSON, with the policy above (put in your region and account ID), named `filekit-rate-limits`.

### 6.3 Make a secret

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Keep it somewhere safe (a password manager). Never commit it.

### 6.4 CloudFront sends the secret

For **each** of the two distributions (api-ocr and api-convert): CloudFront → the distribution → **Origins** → select the origin → **Edit** → **Add custom header**:

| Header name | Value |
| --- | --- |
| `X-Origin-Verify` | the secret from 6.3 |

Save, and wait until **Last modified** shows a date instead of *Deploying* (a few minutes).

### 6.5 Deploy the new code, then switch the protections on

```bash
make deploy AWS_ACCOUNT_ID=$AWS_ACCOUNT_ID AWS_REGION=$AWS_REGION
```

Then set the variables. This **replaces all** of a function's variables, so the full set is shown, existing ones included. Put your secret in place of `<SECRET>`:

```bash
aws lambda update-function-configuration --function-name filekit-api-ocr --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev,http://localhost:8000","OCR_PDF_MAX_PAGES":"10","ORIGIN_SECRET":"<SECRET>","RATE_LIMIT_TABLE":"filekit-rate-limits","RATE_LIMIT_PER_MINUTE":"15","RATE_LIMIT_PER_HOUR":"200"}}'
aws lambda update-function-configuration --function-name filekit-api-convert --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev,http://localhost:8000","ORIGIN_SECRET":"<SECRET>","RATE_LIMIT_TABLE":"filekit-rate-limits","RATE_LIMIT_PER_MINUTE":"30","RATE_LIMIT_PER_HOUR":"500"}}'
```

The limits count tool requests (POST) only. One "Image to Text PDF" with 10 images is one request. OCR gets lower limits because each request costs more.

### 6.6 Test

```bash
# Through CloudFront: works
curl https://api-ocr.filekit.tools/health
# The Function URL directly: now refused with {"detail":"Forbidden"}
curl https://<id>.lambda-url.<region>.on.aws/health
```

Then use a few tools on filekit.tools as usual. To see the rate limit, send 16 requests within a minute:

```bash
for i in $(seq 16); do curl -s -o /dev/null -w "%{http_code} " -X POST https://api-ocr.filekit.tools/image/extract-text; done
```

The first 15 return `422` (no file sent) and the last `429`.

**If something goes wrong**, remove `ORIGIN_SECRET` and `RATE_LIMIT_TABLE` from the variables (send the set without them): the APIs work as before. If DynamoDB has a problem, the APIs don't fail: they log it and let requests through.

---

## 7. Large files (S3)

Lambda takes and returns at most 6 MB per request, which leaves about 4 MB of file. For anything bigger, the APIs use a private S3 bucket (`packages/common/src/filekit_common/storage.py`):

- **Uploads:** the browser asks the API for a one-time upload form (`POST /uploads`), sends the file straight to S3, then calls the tool with a short reference instead of the file. The API reads the file from S3 and deletes it there.
- **Results:** a result over 4 MB is put in S3, and the browser downloads it through a private link that expires after 15 minutes.
- A lifecycle rule deletes anything left in the bucket after a day.

Without the bucket (`UPLOAD_BUCKET` not set), everything works as before, with the 4 MB limit. Do the steps in order: the portal raises its limit to 50 MB, so deploy it last.

### 7.1 Bucket

Bucket names are global, so add something random:

```bash
export UPLOAD_BUCKET=filekit-uploads-$(python -c "import secrets; print(secrets.token_hex(4))")
echo $UPLOAD_BUCKET   # note it next to your other values
aws s3api create-bucket --bucket $UPLOAD_BUCKET --region $AWS_REGION \
  --create-bucket-configuration LocationConstraint=$AWS_REGION
```

New buckets block all public access and encrypt everything by default; leave both as they are.

### 7.2 Delete everything after a day

```bash
aws s3api put-bucket-lifecycle-configuration --bucket $UPLOAD_BUCKET --lifecycle-configuration \
  '{"Rules":[{"ID":"delete-after-a-day","Status":"Enabled","Filter":{},"Expiration":{"Days":1},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":1}}]}'
```

### 7.3 Let the portal upload and download (CORS)

```bash
aws s3api put-bucket-cors --bucket $UPLOAD_BUCKET --cors-configuration \
  '{"CORSRules":[{"AllowedOrigins":["https://filekit.tools","https://filekit.pages.dev","http://localhost:8000"],"AllowedMethods":["GET","POST"],"AllowedHeaders":["*"],"MaxAgeSeconds":3600}]}'
```

### 7.4 Let the functions use the bucket

```bash
aws iam put-role-policy --role-name filekit-lambda --policy-name filekit-uploads \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":[\"s3:PutObject\",\"s3:GetObject\",\"s3:DeleteObject\"],\"Resource\":\"arn:aws:s3:::$UPLOAD_BUCKET/*\"}]}"
```

As in 6.2: if you get `AccessDenied`, add it in the console as an inline policy named `filekit-uploads` (put in your bucket name).

### 7.5 More time and memory for api-convert

Compressing or merging 50 MB of PDFs needs more than 30 seconds and 512 MB:

```bash
aws lambda update-function-configuration --function-name filekit-api-convert --region $AWS_REGION \
  --memory-size 1024 --timeout 60
```

And in CloudFront → the api-convert distribution → **Origins** → Edit → **Response timeout**: **60**.

### 7.6 Deploy the new code, then switch it on

```bash
make deploy AWS_ACCOUNT_ID=$AWS_ACCOUNT_ID AWS_REGION=$AWS_REGION
aws lambda wait function-updated --function-name filekit-api-convert --region $AWS_REGION
```

Add `UPLOAD_BUCKET` to the full sets of variables from 6.5 (put in your secret and bucket name):

```bash
aws lambda update-function-configuration --function-name filekit-api-ocr --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev,http://localhost:8000","OCR_PDF_MAX_PAGES":"10","ORIGIN_SECRET":"<SECRET>","RATE_LIMIT_TABLE":"filekit-rate-limits","RATE_LIMIT_PER_MINUTE":"15","RATE_LIMIT_PER_HOUR":"200","UPLOAD_BUCKET":"<BUCKET>"}}'
aws lambda update-function-configuration --function-name filekit-api-convert --region $AWS_REGION \
  --environment '{"Variables":{"CORS_ALLOW_ORIGINS":"https://filekit.tools,https://filekit.pages.dev,http://localhost:8000","ORIGIN_SECRET":"<SECRET>","RATE_LIMIT_TABLE":"filekit-rate-limits","RATE_LIMIT_PER_MINUTE":"30","RATE_LIMIT_PER_HOUR":"500","UPLOAD_BUCKET":"<BUCKET>"}}'
```

`MAX_UPLOAD_MB` (default `50`) sets the most one tool call takes in total. If you change it, change `MAX_UPLOAD_SIZE` in `apps/portal/lib/api.ts` to match. A call with large files makes two requests (`/uploads`, then the tool), and both count towards the rate limits.

Then deploy the portal:

```bash
make portal-deploy API_OCR_URL=https://api-ocr.filekit.tools API_CONVERT_URL=https://api-convert.filekit.tools API_OFFICE_URL=https://api-office.filekit.tools
```

### 7.7 Test

```bash
curl -s -X POST https://api-convert.filekit.tools/uploads -H 'Content-Type: application/json' \
  -d '{"files":[{"name":"test.pdf","size":10000000}]}' | head -c 200
```

This returns `{"uploads":[{"key":"uploads/...","url":"https://filekit-uploads-....s3.ap-southeast-1.amazonaws.com/",...`. A `404` with *"Files over 4 MB aren't supported here"* means `UPLOAD_BUCKET` isn't set.

Then on filekit.tools, merge two PDFs that are bigger than 4 MB together. In the browser's developer tools (Network), you see the uploads go to `s3.ap-southeast-1.amazonaws.com`. After a minute, the bucket is empty again apart from the result (`aws s3 ls s3://$UPLOAD_BUCKET --recursive`), and the next day that is gone too.

**If something goes wrong**, remove `UPLOAD_BUCKET` from the variables: the APIs go back to the 4 MB limit, and the portal shows the API's message for bigger files.

---

## 8. Word to PDF (api-office)

A third API, with LibreOffice in it; PowerPoint to PDF and Excel to PDF use it too. It uses the same role, rate limits, bucket and secret as the other two. Deploy the portal last: until then, nothing on the site changes.

### 8.1 Image

With the `export` lines from Part 2 set and Docker Desktop running:

```bash
aws ecr create-repository --repository-name api-office --region $AWS_REGION
make push-api-office
```

### 8.2 Function

The first command copies the variables of api-convert (CORS, secret, rate limits, bucket) to a file, so you don't have to type the secret. The last one deletes that file:

```bash
aws lambda get-function-configuration --function-name filekit-api-convert --region $AWS_REGION \
  --query '{Variables:Environment.Variables}' --output json > office-env.json
aws lambda create-function --function-name filekit-api-office --package-type Image \
  --code ImageUri=$REG/api-office:latest --role $ROLE --architectures x86_64 \
  --memory-size 2048 --timeout 60 --region $AWS_REGION \
  --environment file://office-env.json --query State --output text
rm office-env.json
aws lambda wait function-active-v2 --function-name filekit-api-office --region $AWS_REGION
```

Then limit its logs like the others: CloudWatch → Log groups → `/aws/lambda/filekit-api-office` (it appears after the first request) → Actions → Edit retention.

### 8.3 Function URL

As in 2.5: Lambda console → `filekit-api-office` → Configuration → **Function URL** → Create. Auth type **NONE**, CORS **off**.

### 8.4 Certificate

Certificate Manager in **us-east-1** → **Request** → public certificate for `api-office.filekit.tools` → DNS validation. Add its CNAME record in Cloudflare (**DNS only**) and wait for *Issued*, as in 3.1.

### 8.5 CloudFront distribution

Create one as in 3.2, with the same settings as api-ocr (response timeout **60** s), this function's URL host as the origin, `api-office.filekit.tools` as the alternate domain name, and the new certificate. Also add the `X-Origin-Verify` custom header with your secret (6.4).

### 8.6 DNS record

Cloudflare → DNS → Add record: CNAME, `api-office`, *the new distribution's domain*, **DNS only**.

### 8.7 Test, then deploy the portal

```bash
curl https://api-office.filekit.tools/health
curl -F "file=@some-document.docx" https://api-office.filekit.tools/word/to-pdf -o test.pdf
make portal-deploy API_OCR_URL=https://api-ocr.filekit.tools API_CONVERT_URL=https://api-convert.filekit.tools API_OFFICE_URL=https://api-office.filekit.tools
```

Open `test.pdf`, then try the tool on the site, also with a file over 4 MB.

---

## 9. Deploying updates

```bash
make deploy                 # rebuild and update all Lambda functions
make deploy-api-ocr         # or only one
make portal-deploy API_OCR_URL=https://api-ocr.filekit.tools API_CONVERT_URL=https://api-convert.filekit.tools API_OFFICE_URL=https://api-office.filekit.tools
```

`make deploy` and `make push` need `AWS_ACCOUNT_ID` and `AWS_REGION`: either the `export` lines from Part 2, or pass them: `make deploy AWS_ACCOUNT_ID=... AWS_REGION=...`.

### Changing environment variables

`update-function-configuration --environment` **replaces all** of a function's variables, so always send the complete set: start from the commands in 7.6, which list them all.

Or edit them in the console: Lambda → function → Configuration → Environment variables.

---

## 10. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `not authorized to perform: iam:PassRole` | Your user lacks the inline policy from [Part 0](#aws-user-and-permissions). Add it as root or an admin. |
| `not authorized to perform: iam:PutUserPolicy` | A user can't give itself permissions. Sign in as root or an admin. |
| `image manifest media type ... is not supported` | The image was built without `--provenance=false`. Use `make push`, not a plain `docker build`. |
| `decreases account's UnreservedConcurrentExecution below its minimum value of [10]` | New-account limit; skip reserved concurrency (see 2.4). |
| `'NUXT_PUBLIC_SITE_URL' is not recognized ...` | An old Makefile; update it. Current targets work in cmd, PowerShell and bash. |
| Browser console: *blocked by CORS policy* | The site's address is missing from `CORS_ALLOW_ORIGINS` (exact match, with `https://`, no trailing `/`), or CORS is *also* enabled on the Function URL; turn that off. |
| `403 Forbidden` from api-ocr.filekit.tools | The CloudFront origin request policy isn't **AllViewerExceptHostHeader**. |
| `429` "You've made a lot of requests" while testing | The rate limit. Wait a minute, or raise `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_PER_HOUR` (Part 6.5). |
| Every tool fails with `Forbidden` | `ORIGIN_SECRET` on the function doesn't match the `X-Origin-Verify` header on the CloudFront origin (Part 6.4): check both for typos or spaces. |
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
