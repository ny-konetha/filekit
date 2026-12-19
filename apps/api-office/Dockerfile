# Build from the repo root: docker build -f apps/api-office/Dockerfile -t api-office .
# Debian, not AWS's Python image like the other APIs: it has LibreOffice and the fonts.
FROM python:3.12-slim-trixie

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libreoffice-writer-nogui libreoffice-impress-nogui libreoffice-calc-nogui \
      fonts-crosextra-carlito fonts-crosextra-caladea fonts-liberation fonts-dejavu-core \
      fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji fonts-thai-tlwg fonts-opensymbol fonts-urw-base35 \
 && rm -rf /var/lib/apt/lists/*
COPY apps/api-office/fonts.conf /etc/fonts/local.conf
RUN fc-cache -f

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /build

# Workspace files needed to resolve this service from the lockfile
COPY pyproject.toml uv.lock ./
COPY apps/api-office/pyproject.toml apps/api-office/
COPY packages/common packages/common

# Install the exact locked dependencies (including the shared package)
RUN uv export --frozen --package api-office --no-dev --no-hashes --no-editable --no-emit-project -o requirements.txt \
 && uv pip install --system --no-cache --no-deps -r requirements.txt \
 && rm -rf /build

WORKDIR /var/task
COPY apps/api-office/app ./app

# To run it outside Lambda: make api-office
ENTRYPOINT ["python", "-m", "awslambdaric"]
CMD ["app.main.handler"]
