import boto3
import pytest
from fastapi.testclient import TestClient
from moto import mock_aws

from filekit_common import create_app
from filekit_common.protection import RateLimiter

TABLE = "filekit-rate-limits"
SECRET = "s3cret"
ORIGIN = "https://filekit.tools"


@pytest.fixture
def db():
  with mock_aws():
    client = boto3.client("dynamodb")
    client.create_table(
        TableName=TABLE, BillingMode="PAY_PER_REQUEST",
        AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"}],
        KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}],
    )
    yield client


@pytest.fixture
def client(db, monkeypatch):
  monkeypatch.setenv("ORIGIN_SECRET", SECRET)
  monkeypatch.setenv("RATE_LIMIT_TABLE", TABLE)
  monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "3")
  monkeypatch.setenv("RATE_LIMIT_PER_HOUR", "5")
  monkeypatch.setenv("CORS_ALLOW_ORIGINS", ORIGIN)
  app = create_app("test", "Test")

  @app.post("/tool")
  async def tool():
    return {"ok": True}

  return TestClient(app)


def post(client, ip="9.9.9.9", secret=SECRET, forwarded=None):
  headers = {"origin": ORIGIN, "x-forwarded-for": forwarded or ip}
  if secret:
    headers["x-origin-verify"] = secret
  return client.post("/tool", headers=headers)


def test_requests_without_the_secret_are_refused(client):
  response = post(client, secret=None)
  assert response.status_code == 403
  # CORS headers are still there, so the browser can read the error
  assert response.headers["access-control-allow-origin"] == ORIGIN
  assert post(client, secret="wrong").status_code == 403


def test_preflight_needs_no_secret(client):
  response = client.options("/tool", headers={"origin": ORIGIN, "access-control-request-method": "POST"})
  assert response.status_code == 200


def test_rate_limit_per_visitor(client):
  assert [post(client).status_code for _ in range(3)] == [200, 200, 200]
  limited = post(client)
  assert limited.status_code == 429
  assert int(limited.headers["retry-after"]) > 0
  assert limited.headers["access-control-allow-origin"] == ORIGIN
  # A spoofed first X-Forwarded-For entry doesn't help: the last one is CloudFront's
  assert post(client, forwarded="1.2.3.4, 9.9.9.9").status_code == 429
  assert post(client, ip="8.8.8.8").status_code == 200


def test_get_requests_are_not_counted(client):
  for _ in range(5):
    assert client.get("/health", headers={"x-origin-verify": SECRET, "x-forwarded-for": "9.9.9.9"}).status_code == 200
  assert post(client).status_code == 200


def test_ip_addresses_are_not_stored(client, db):
  post(client)
  items = db.scan(TableName=TABLE)["Items"]
  assert items
  assert not any("9.9.9.9" in str(item) for item in items)


def test_hour_limit(db):
  limiter = RateLimiter(TABLE, "test", per_minute=3, per_hour=5, salt="x")
  start = 1_800_000_000 - (1_800_000_000 % 3600)
  results = [limiter.retry_after("7.7.7.7", now=start + 70 * i) for i in range(6)]
  assert results[:5] == [None] * 5
  assert results[5] is not None


def test_fails_open_when_the_table_is_missing(client, db):
  db.delete_table(TableName=TABLE)
  assert post(client, ip="5.5.5.5").status_code == 200
