import os

# ONNX Runtime sends usage events to Microsoft unless this is set before it loads
# (see its Privacy.md). Nothing about our visitors' requests should go anywhere.
os.environ["ORT_DISABLE_TELEMETRY"] = "1"
