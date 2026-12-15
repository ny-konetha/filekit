from collections.abc import Collection

from fastapi import HTTPException, UploadFile

from filekit_common.storage import UPLOAD_TYPE, read_stored_upload


async def read_upload(file: UploadFile, allowed_types: Collection[str], kind: str) -> bytes:
  """Read an uploaded file, rejecting wrong content types and empty uploads with a 400.

  A large file arrives as a placeholder pointing at its copy in S3 (see storage.py).
  """
  if file.content_type == UPLOAD_TYPE:
    content_type, data = await read_stored_upload(await file.read())
  else:
    content_type, data = file.content_type, None
  if content_type not in allowed_types:
    raise HTTPException(status_code=400, detail=f"Expected {kind}")

  if data is None:
    data = await file.read()
  if not data:
    raise HTTPException(status_code=400, detail="Uploaded file is empty")
  return data
