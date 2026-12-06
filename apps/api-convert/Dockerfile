# Build from the repo root: docker build -f apps/api-convert/Dockerfile -t api-convert .
FROM public.ecr.aws/lambda/python:3.12

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /build

# Workspace files needed to resolve this service from the lockfile
COPY pyproject.toml uv.lock ./
COPY apps/api-convert/pyproject.toml apps/api-convert/
COPY packages/common packages/common

# Install the exact locked dependencies (including the shared package)
RUN uv export --frozen --package api-convert --no-dev --no-hashes --no-editable --no-emit-project -o requirements.txt \
 && uv pip install --system --no-cache --no-deps -r requirements.txt \
 && rm -rf /build

WORKDIR ${LAMBDA_TASK_ROOT}
COPY apps/api-convert/app ./app

CMD ["app.main.handler"]
