"""Download the background-removal model to models/ (once; 170 MB, checked against its SHA-256).

Run by the Dockerfile, `make api-ocr` and CI. The model is ISNet (general use) from
DIS, https://github.com/xuebinqin/DIS, Apache-2.0, converted to ONNX by rembg.
"""

import hashlib
import urllib.request
from pathlib import Path

URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
SHA256 = "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a"
MODEL = Path(__file__).parent / "models" / "isnet-general-use.onnx"


def main() -> None:
  if MODEL.exists():
    return
  print(f"Downloading {URL} (170 MB)", flush=True)
  MODEL.parent.mkdir(exist_ok=True)
  partial = MODEL.with_suffix(".part")
  digest = hashlib.sha256()
  with urllib.request.urlopen(URL, timeout=60) as response, partial.open("wb") as out:
    while chunk := response.read(1 << 20):
      digest.update(chunk)
      out.write(chunk)
  if digest.hexdigest() != SHA256:
    partial.unlink()
    raise SystemExit("The downloaded model is not the expected file (wrong SHA-256)")
  partial.replace(MODEL)


if __name__ == "__main__":
  main()
