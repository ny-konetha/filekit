"""Abuse protection shared by every API: only CloudFront may call us, and each
visitor gets a limited number of requests per minute and per hour.

Both are off unless configured, so local development needs nothing:

- ORIGIN_SECRET: CloudFront adds it to every request as the X-Origin-Verify
  header. Requests without it (someone calling the Lambda Function URL
  directly, skipping CloudFront) get a 403.
- RATE_LIMIT_TABLE: a DynamoDB table (partition key `pk`, string; TTL on
  `expires`) that counts requests per visitor. RATE_LIMIT_PER_MINUTE and
  RATE_LIMIT_PER_HOUR set the limits.

Visitors are identified by a hash of their IP address, never the address
itself, and counters expire after the hour they count.
"""

import hashlib
import hmac
import logging
import math
import os
import time

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

logger = logging.getLogger("filekit.protection")

ORIGIN_HEADER = "x-origin-verify"


def client_ip(request: Request) -> str | None:
  """The visitor's IP address, as CloudFront saw it.

  CloudFront appends the address it received the request from to
  X-Forwarded-For, so the last entry is trustworthy; earlier entries can be
  made up by the client.
  """
  forwarded = request.headers.get("x-forwarded-for", "")
  last = forwarded.rsplit(",", 1)[-1].strip()
  return last or (request.client.host if request.client else None)


class OriginSecretMiddleware(BaseHTTPMiddleware):
  """Reject requests that didn't come through CloudFront."""

  def __init__(self, app, secret: str):
    super().__init__(app)
    self.secret = secret.encode()

  async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
    given = request.headers.get(ORIGIN_HEADER, "").encode()
    if not hmac.compare_digest(given, self.secret):
      return JSONResponse({"detail": "Forbidden"}, status_code=403)
    return await call_next(request)


class RateLimiter:
  """Fixed-window counters in DynamoDB: one item per visitor per window."""

  def __init__(self, table: str, service: str, per_minute: int, per_hour: int, salt: str):
    import boto3  # only needed when rate limiting is on

    self.client = boto3.client("dynamodb")
    self.table = table
    self.service = service
    self.windows = [(60, per_minute), (3600, per_hour)]
    self.salt = salt.encode()

  def _visitor(self, ip: str) -> str:
    return hashlib.sha256(self.salt + ip.encode()).hexdigest()[:32]

  def _count(self, key: str, expires: int) -> int:
    result = self.client.update_item(
        TableName=self.table,
        Key={"pk": {"S": key}},
        UpdateExpression="ADD hits :one SET expires = if_not_exists(expires, :expires)",
        ExpressionAttributeValues={":one": {"N": "1"}, ":expires": {"N": str(expires)}},
        ReturnValues="UPDATED_NEW",
    )
    return int(result["Attributes"]["hits"]["N"])

  def retry_after(self, ip: str, now: float | None = None) -> int | None:
    """Count this request; return the seconds to wait if it's over a limit."""
    now = time.time() if now is None else now
    visitor = self._visitor(ip)
    for seconds, limit in self.windows:
      window = int(now // seconds)
      end = (window + 1) * seconds
      hits = self._count(f"{self.service}#{visitor}#{seconds}#{window}", end + 60)
      if hits > limit:
        return max(1, math.ceil(end - now))
    return None


def _wait_text(seconds: int) -> str:
  if seconds < 90:
    return "a minute"
  minutes = math.ceil(seconds / 60)
  return f"{minutes} minutes"


class RateLimitMiddleware(BaseHTTPMiddleware):
  """Limit how often one visitor can use the tools (POST requests)."""

  def __init__(self, app, limiter: RateLimiter):
    super().__init__(app)
    self.limiter = limiter

  async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
    ip = client_ip(request)
    if request.method == "POST" and ip:
      try:
        wait = self.limiter.retry_after(ip)
      except Exception:
        logger.exception("Rate limit check failed; allowing the request")
        wait = None
      if wait is not None:
        return JSONResponse(
            {"detail": f"You've made a lot of requests. Please wait {_wait_text(wait)} and try again."},
            status_code=429,
            headers={"Retry-After": str(wait)},
        )
    return await call_next(request)


def add_protection(app, service_name: str) -> None:
  """Add whichever protections are configured in the environment."""
  table = os.getenv("RATE_LIMIT_TABLE")
  if table:
    limiter = RateLimiter(
        table,
        service_name,
        per_minute=int(os.getenv("RATE_LIMIT_PER_MINUTE", "20")),
        per_hour=int(os.getenv("RATE_LIMIT_PER_HOUR", "300")),
        salt=os.getenv("ORIGIN_SECRET", "filekit"),
    )
    app.add_middleware(RateLimitMiddleware, limiter=limiter)
  secret = os.getenv("ORIGIN_SECRET")
  if secret:
    app.add_middleware(OriginSecretMiddleware, secret=secret)
