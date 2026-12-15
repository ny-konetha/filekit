"""Shared building blocks for Filekit API services."""

from filekit_common.app import create_app, create_handler
from filekit_common.storage import MAX_RESULT_BYTES
from filekit_common.uploads import read_upload

__all__ = ["MAX_RESULT_BYTES", "create_app", "create_handler", "read_upload"]
