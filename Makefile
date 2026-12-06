# Run from the repo root. See README.md for details.
#
#   make install                       install Python + Node deps
#   make dev                           run both APIs and the portal
#   make build                         build all API images
#   make push AWS_ACCOUNT_ID=... AWS_REGION=...   log in to ECR and push

APIS := api-convert api-ocr
TAG  ?= latest

AWS_REGION     ?=
AWS_ACCOUNT_ID ?=
REGISTRY        = $(AWS_ACCOUNT_ID).dkr.ecr.$(AWS_REGION).amazonaws.com

.PHONY: install dev api-convert api-ocr portal \
        build $(addprefix build-,$(APIS)) portal-build \
        ecr-login push $(addprefix push-,$(APIS)) lint check-aws

# ---------- Setup ----------

install:
	uv sync --all-packages
	pnpm install

# ---------- Run locally ----------

dev:
	@$(MAKE) -j3 api-convert api-ocr portal

api-convert:
	uv run --package api-convert uvicorn app.main:app --app-dir apps/api-convert --reload --port 3000

api-ocr:
	uv run --package api-ocr uvicorn app.main:app --app-dir apps/api-ocr --reload --port 3001

portal:
	pnpm --filter portal dev

# ---------- Build ----------

build: $(addprefix build-,$(APIS))

$(addprefix build-,$(APIS)): build-%:
	docker build -f apps/$*/Dockerfile -t $*:$(TAG) .

portal-build:
	pnpm --filter portal build

# ---------- Deploy (AWS ECR) ----------

check-aws:
ifeq ($(strip $(AWS_ACCOUNT_ID)),)
	$(error Set AWS_ACCOUNT_ID, e.g. make push AWS_ACCOUNT_ID=123456789012 AWS_REGION=ap-southeast-1)
endif
ifeq ($(strip $(AWS_REGION)),)
	$(error Set AWS_REGION, e.g. make push AWS_ACCOUNT_ID=123456789012 AWS_REGION=ap-southeast-1)
endif

ecr-login: check-aws
	aws ecr get-login-password --region $(AWS_REGION) | docker login --username AWS --password-stdin $(REGISTRY)

push: ecr-login $(addprefix push-,$(APIS))

$(addprefix push-,$(APIS)): push-%: check-aws build-%
	docker tag $*:$(TAG) $(REGISTRY)/$*:$(TAG)
	docker push $(REGISTRY)/$*:$(TAG)

# ---------- Quality ----------

lint:
	uvx ruff check apps packages
