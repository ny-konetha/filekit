# Build from the repo root: docker build -f apps/api-ocr/Dockerfile -t api-ocr .
FROM public.ecr.aws/lambda/python:3.12

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

# The background-removal model, before the rest: it's big and never changes
COPY apps/api-ocr/get_model.py ${LAMBDA_TASK_ROOT}/
RUN python ${LAMBDA_TASK_ROOT}/get_model.py

WORKDIR /build

# Workspace files needed to resolve this service from the lockfile
COPY pyproject.toml uv.lock ./
COPY apps/api-ocr/pyproject.toml apps/api-ocr/
COPY packages/common packages/common

# Install the exact locked dependencies (including the shared package).
# rapidocr depends on opencv-python, which needs libGL (absent in the Lambda image),
# so swap it for the headless build of the same version.
RUN uv export --frozen --package api-ocr --no-dev --no-hashes --no-editable --no-emit-project -o requirements.txt \
 && sed -i 's/^opencv-python==/opencv-python-headless==/' requirements.txt \
 && uv pip install --system --no-cache --no-deps -r requirements.txt \
 && rm -rf /build

WORKDIR ${LAMBDA_TASK_ROOT}
COPY apps/api-ocr/app ./app

CMD ["app.main.handler"]
