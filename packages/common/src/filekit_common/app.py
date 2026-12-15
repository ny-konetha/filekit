import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from mangum import Mangum

from filekit_common.protection import add_protection
from filekit_common.storage import ResultLinkMiddleware
from filekit_common.storage import router as uploads_router


def _cors_origins() -> list[str]:
  # Comma-separated, e.g. "https://filekit.tools,http://localhost:8000". Defaults to all.
  raw = os.getenv("CORS_ALLOW_ORIGINS", "*")
  return [origin.strip() for origin in raw.split(",") if origin.strip()]


def create_app(service_name: str, title: str) -> FastAPI:
  """FastAPI app with the CORS policy and /health route every service shares."""
  app = FastAPI(title=title)

  # Middleware added later wraps what's added earlier. Results too big for Lambda
  # go through S3 (innermost); CORS goes last so that it's outermost, and the
  # browser can read the 403 / 429 errors from inside
  app.add_middleware(ResultLinkMiddleware)
  add_protection(app, service_name)
  app.add_middleware(
      CORSMiddleware,
      allow_origins=_cors_origins(),
      allow_methods=["*"],
      allow_headers=["*"],
  )

  app.include_router(uploads_router)

  @app.get("/health")
  async def health():
    return {"status": "ok", "service": service_name}

  return app


def create_handler(app: FastAPI) -> Mangum:
  """AWS Lambda entry point for the app."""
  return Mangum(app, lifespan="off")
