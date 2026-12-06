from collections.abc import Collection

from fastapi import HTTPException, UploadFile


async def read_upload(file: UploadFile, allowed_types: Collection[str], kind: str) -> bytes:
  """Read an uploaded file, rejecting wrong content types and empty uploads with a 400."""
  if file.content_type not in allowed_types:
    raise HTTPException(status_code=400, detail=f"Expected {kind}")

  data = await file.read()
  if not data:
    raise HTTPException(status_code=400, detail="Uploaded file is empty")
  return data
