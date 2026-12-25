# Run from the repo root. See README.md for details.
#
#   make install                       install Python + Node deps
#   make dev                           run the APIs (api-office needs Docker) and the portal
#   make build                         build all API images
#   make push AWS_ACCOUNT_ID=... AWS_REGION=...   log in to ECR and push
#   make deploy AWS_ACCOUNT_ID=... AWS_REGION=... build, push and update the Lambda functions
#   make portal-deploy API_OCR_URL=... API_CONVERT_URL=... API_OFFICE_URL=...  build the portal and upload it to Cloudflare Pages
#   make check                         lint, tests and type check (what CI runs)

APIS := api-convert api-ocr api-office
TAG  ?= latest

AWS_REGION     ?=
AWS_ACCOUNT_ID ?=
REGISTRY        = $(AWS_ACCOUNT_ID).dkr.ecr.$(AWS_REGION).amazonaws.com
# Lambda function names: filekit-api-convert, filekit-api-ocr
FUNCTION_PREFIX ?= filekit-

# Portal (Cloudflare Pages). The API URLs are built into the static site.
PAGES_PROJECT   ?= filekit
SITE_URL        ?= https://filekit.tools
API_OCR_URL     ?=
API_CONVERT_URL ?=
API_OFFICE_URL  ?=

.PHONY: install dev api-convert api-ocr api-office test-api-office portal \
        build $(addprefix build-,$(APIS)) portal-build portal-generate portal-deploy check-portal \
        ecr-login ecr-repos $(addprefix ecr-repo-,$(APIS)) push $(addprefix push-,$(APIS))         deploy $(addprefix deploy-,$(APIS)) lint test typecheck check check-aws check-docker

# ---------- Setup ----------

install:
	uv sync --all-packages
	pnpm install

# ---------- Run locally ----------

dev:
	@$(MAKE) -j4 api-convert api-ocr api-office portal

api-convert:
	uv run --package api-convert uvicorn app.main:app --app-dir apps/api-convert --reload --port 3000

api-ocr:
	uv run apps/api-ocr/get_model.py
	uv run --package api-ocr uvicorn app.main:app --app-dir apps/api-ocr --reload --port 3001

# LibreOffice is in the image, so this one runs in Docker (rebuild after changes)
api-office: build-api-office
	docker run --rm -p 3002:3002 --entrypoint uvicorn api-office:$(TAG) app.main:app --host 0.0.0.0 --port 3002

portal:
	pnpm --filter portal dev

# ---------- Build ----------

build: $(addprefix build-,$(APIS))

# Builds, pushes and deploys need Docker Desktop running: stop at once with a
# clear message instead of a confusing error halfway through. Written with make
# functions, not shell syntax, because make on Windows may run recipes with
# either cmd.exe or sh.
check-docker:
	$(eval DOCKER_SERVER := $(shell docker info --format "{{.ServerVersion}}"))
	$(if $(filter 0,$(.SHELLSTATUS)),,$(error Docker isn't running. Start Docker Desktop, wait until it says it's running, and try again))

# Lambda runs linux/amd64 (x86_64) and rejects images with provenance
# attestations ("image manifest media type not supported")
$(addprefix build-,$(APIS)): build-%: check-docker
	docker build --platform linux/amd64 --provenance=false -f apps/$*/Dockerfile -t $*:$(TAG) .

portal-build:
	pnpm --filter portal build

# Static site (HTML, JS, sitemap) in apps/portal/.output/public.
# Recipes here must also work in cmd.exe (make on Windows): pass settings as
# exported make variables, not "VAR=value command".
portal-generate: export NUXT_PUBLIC_SITE_URL = $(SITE_URL)
portal-generate: export NUXT_PUBLIC_API_OCR_URL = $(API_OCR_URL)
portal-generate: export NUXT_PUBLIC_API_CONVERT_URL = $(API_CONVERT_URL)
portal-generate: export NUXT_PUBLIC_API_OFFICE_URL = $(API_OFFICE_URL)
portal-generate: check-portal
	pnpm --filter portal generate

check-portal:
ifeq ($(strip $(API_OCR_URL)),)
	$(error Set API_OCR_URL and API_CONVERT_URL to the Lambda Function URLs, e.g. make portal-deploy API_OCR_URL=https://xxx.lambda-url.ap-southeast-1.on.aws API_CONVERT_URL=https://yyy.lambda-url.ap-southeast-1.on.aws)
endif
ifeq ($(strip $(API_CONVERT_URL)),)
	$(error Set API_CONVERT_URL to the api-convert Lambda Function URL)
endif
ifeq ($(strip $(API_OFFICE_URL)),)
	$(error Set API_OFFICE_URL too, e.g. API_OFFICE_URL=https://api-office.filekit.tools)
endif

# ---------- Deploy (AWS ECR) ----------

check-aws:
ifeq ($(strip $(AWS_ACCOUNT_ID)),)
	$(error Set AWS_ACCOUNT_ID, e.g. make push AWS_ACCOUNT_ID=123456789012 AWS_REGION=ap-southeast-1)
endif
ifeq ($(strip $(AWS_REGION)),)
	$(error Set AWS_REGION, e.g. make push AWS_ACCOUNT_ID=123456789012 AWS_REGION=ap-southeast-1)
endif

ecr-login: check-aws check-docker
	aws ecr get-login-password --region $(AWS_REGION) | docker login --username AWS --password-stdin $(REGISTRY)

# One-time: create an ECR repository per API ("already exists" errors are ignored)
ecr-repos: $(addprefix ecr-repo-,$(APIS))

$(addprefix ecr-repo-,$(APIS)): ecr-repo-%: check-aws
	-aws ecr create-repository --repository-name $* --region $(AWS_REGION) --query repository.repositoryUri --output text

push: $(addprefix push-,$(APIS))

$(addprefix push-,$(APIS)): push-%: check-aws ecr-login build-%
	docker tag $*:$(TAG) $(REGISTRY)/$*:$(TAG)
	docker push $(REGISTRY)/$*:$(TAG)

# Push the new image and point the existing Lambda function at it
deploy: $(addprefix deploy-,$(APIS))

$(addprefix deploy-,$(APIS)): deploy-%: push-%
	aws lambda update-function-code --function-name $(FUNCTION_PREFIX)$* --image-uri $(REGISTRY)/$*:$(TAG) --region $(AWS_REGION) --query LastUpdateStatus --output text
	aws lambda wait function-updated-v2 --function-name $(FUNCTION_PREFIX)$* --region $(AWS_REGION)
	@echo $(FUNCTION_PREFIX)$* updated

# ---------- Deploy the portal (Cloudflare Pages) ----------

# First time: pnpm dlx wrangler login
portal-deploy: portal-generate
	pnpm dlx wrangler pages deploy apps/portal/.output/public --project-name $(PAGES_PROJECT) --branch main

# ---------- Quality ----------

lint:
	uvx ruff check apps packages

# Each API has its own `app` package, so each gets its own pytest run
test:
	uv run apps/api-ocr/get_model.py
	uv run pytest packages/common
	uv run pytest apps/api-convert
	uv run pytest apps/api-ocr
	uv run pytest apps/api-office
	pnpm --filter portal test

# All of api-office's tests: those that convert documents are skipped without LibreOffice
test-api-office: build-api-office
	docker build --platform linux/amd64 --provenance=false -f apps/api-office/Dockerfile.test --build-arg IMAGE=api-office:$(TAG) -t api-office-test .
	docker run --rm --read-only --tmpfs /tmp:size=512m,exec --user 1000 --memory 2048m api-office-test

typecheck:
	pnpm --filter portal typecheck

check: lint test typecheck
