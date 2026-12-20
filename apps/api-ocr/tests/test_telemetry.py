import os
import subprocess
import sys
from pathlib import Path

# Fails if ONNX Runtime is imported before its telemetry is turned off
CHECK = """
import builtins, os, sys
real = builtins.__import__
def check(name, *args, **kwargs):
  if name.split(".")[0] == "onnxruntime":
    assert os.environ.get("ORT_DISABLE_TELEMETRY") == "1", "onnxruntime loaded first"
  return real(name, *args, **kwargs)
builtins.__import__ = check
import app.main
assert "onnxruntime" in sys.modules
"""


def test_onnx_runtime_telemetry_is_off_before_it_loads():
  env = {name: value for name, value in os.environ.items() if name != "ORT_DISABLE_TELEMETRY"}
  env["PYTHONPATH"] = str(Path(__file__).parent.parent)
  result = subprocess.run([sys.executable, "-c", CHECK], check=False, env=env, capture_output=True, text=True)
  assert result.returncode == 0, result.stderr
