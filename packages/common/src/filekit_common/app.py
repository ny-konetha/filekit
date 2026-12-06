import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from mangum import Mangum


def _cors_origins() -> list[str]:
  # Comma-separated, e.g. "https://filekit.tools,http://localhost:8000". Defaults to all.
  raw = os.getenv("CORS_ALLOW_ORIGINS", "*")
  return [origin.strip() for origin in raw.split(",") if origin.strip()]


def create_app(service_name: str, title: str) -> FastAPI:
  """FastAPI app with the CORS policy and /health route every service shares."""
  app = FastAPI(title=title)

  app.add_middleware(
      CORSMiddleware,
      allow_origins=_cors_origins(),
      allow_methods=["*"],
      allow_headers=["*"],
  )

  @app.get("/health")
  async def health():
    return {"status": "ok", "service": service_name}

  return app


def create_handler(app: FastAPI) -> Mangum:
  """AWS Lambda entry point for the app."""
  return Mangum(app, lifespan="off")
