"""Find the face in a photo, to make a passport photo from it.

The page crops and scales the photo itself, so it needs only positions: the
face's box, the eyes, nose and mouth, and where the chin is. The top of the
head (with hair, as the rules measure it) comes from the background mask the
page asks for anyway, so it isn't guessed here.

The eye and mouth points lean towards an upright face: on a tilted head they
stay nearly level, so they can't measure the tilt. The page lets people
straighten the photo themselves instead.

Nothing about the person is recognised or kept: only these positions.
"""

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

MODEL = Path(__file__).parent.parent / "models" / "face_detection_yunet_2023mar.onnx"  # see get_model.py

# OpenCV warns about unsupported targets on every detection; harmless, and it clutters the logs
cv2.utils.logging.setLogLevel(cv2.utils.logging.LOG_LEVEL_ERROR)
DETECT_SIDE = 1024  # faces are found in a copy this size at most: plenty, and fast
MIN_SCORE = 0.8
# YuNet's box ends a little below the chin. Measured on portraits, the chin is
# about this far below the mouth, in eye-to-mouth distances.
CHIN_BELOW_MOUTH = 0.65


class NoFace(ValueError):
  pass


@dataclass(frozen=True)
class Point:
  x: float
  y: float


@dataclass(frozen=True)
class Face:
  """In the photo's pixels, upright. "Right eye" is the person's right: on the left of the photo."""

  x: float
  y: float
  width: float
  height: float
  right_eye: Point
  left_eye: Point
  nose: Point
  mouth_right: Point
  mouth_left: Point
  chin: float  # y of the bottom of the chin
  score: float


def _face(row: np.ndarray, scale: float) -> Face:
  values = [float(v) / scale for v in row[:14]]
  x, y, width, height = values[:4]
  right_eye, left_eye, nose, mouth_right, mouth_left = (Point(values[i], values[i + 1]) for i in range(4, 14, 2))
  eyes_y = (right_eye.y + left_eye.y) / 2
  mouth_y = (mouth_right.y + mouth_left.y) / 2
  return Face(
      x=x,
      y=y,
      width=width,
      height=height,
      right_eye=right_eye,
      left_eye=left_eye,
      nose=nose,
      mouth_right=mouth_right,
      mouth_left=mouth_left,
      chin=mouth_y + CHIN_BELOW_MOUTH * (mouth_y - eyes_y),
      score=round(float(row[14]), 3),
  )


def find_faces(image: Image.Image) -> list[Face]:
  """Every face found, the largest first. Raises NoFace if there is none."""
  scale = min(1.0, DETECT_SIDE / max(image.size))
  small = image if scale == 1 else image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
  pixels = cv2.cvtColor(np.asarray(small.convert("RGB")), cv2.COLOR_RGB2BGR)
  detector = cv2.FaceDetectorYN.create(str(MODEL), "", small.size, MIN_SCORE, 0.3, 20)
  _, rows = detector.detect(pixels)
  if rows is None or not len(rows):
    raise NoFace
  faces = [_face(row, scale) for row in rows]
  return sorted(faces, key=lambda face: face.width * face.height, reverse=True)
