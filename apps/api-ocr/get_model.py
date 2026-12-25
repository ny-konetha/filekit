"""Download the bigger models to models/ (once each; checked against their SHA-256).

Run by the Dockerfile, `make api-ocr`, `make test` and CI.
"""

import hashlib
import urllib.request
from pathlib import Path

FOLDER = Path(__file__).parent / "models"
MODELS = [
    # Background removal, 170 MB: ISNet (general use) from DIS, https://github.com/xuebinqin/DIS,
    # Apache-2.0, converted to ONNX by rembg
    (
        "isnet-general-use.onnx",
        "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx",
        "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
    ),
    # Khmer text, 80 MB: anaksor-ocr's recogniser v4, https://huggingface.co/Sokheng/anaksor-ocr, Apache-2.0
    (
        "anaksor-khmer-rec-v4.onnx",
        "https://huggingface.co/Sokheng/anaksor-ocr/resolve/d01e990787f4aefa9bb9a8bf8bfa81417b72eb1d/khmer_rec_svtrv2_latest.onnx",
        "afe130ebd442b35cff553efc91213219d33afc5f1c1883a0ddad402a8d1c96ec",
    ),
    # Faces, 230 KB, for passport photos: YuNet (2023mar) from OpenCV Zoo,
    # https://huggingface.co/opencv/face_detection_yunet, MIT
    (
        "face_detection_yunet_2023mar.onnx",
        "https://huggingface.co/opencv/face_detection_yunet/resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx",
        "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    ),
]


def download(name: str, url: str, sha256: str) -> None:
  model = FOLDER / name
  if model.exists():
    return
  print(f"Downloading {url}", flush=True)
  FOLDER.mkdir(exist_ok=True)
  partial = model.with_suffix(".part")
  digest = hashlib.sha256()
  with urllib.request.urlopen(url, timeout=60) as response, partial.open("wb") as out:
    while chunk := response.read(1 << 20):
      digest.update(chunk)
      out.write(chunk)
  if digest.hexdigest() != sha256:
    partial.unlink()
    raise SystemExit(f"{name} is not the expected file (wrong SHA-256)")
  partial.replace(model)


if __name__ == "__main__":
  for entry in MODELS:
    download(*entry)
