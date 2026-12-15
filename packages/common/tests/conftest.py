import os

# Set before filekit_common is imported: storage.py reads UPLOAD_BUCKET on import.
# Fake credentials: moto stands in for AWS, so nothing reaches the real thing.
os.environ.update(
    UPLOAD_BUCKET="filekit-test",
    AWS_REGION="ap-southeast-1",
    AWS_DEFAULT_REGION="ap-southeast-1",
    AWS_ACCESS_KEY_ID="test",
    AWS_SECRET_ACCESS_KEY="test",
)
for name in ("AWS_PROFILE", "AWS_ENDPOINT_URL", "AWS_ENDPOINT_URL_S3", "ORIGIN_SECRET", "RATE_LIMIT_TABLE"):
  os.environ.pop(name, None)
