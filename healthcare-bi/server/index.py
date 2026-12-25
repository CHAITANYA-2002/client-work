"""Vercel entrypoint: serves the same FastAPI app as local development."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api.main import app  # noqa: E402,F401  (Vercel looks for ``app``)
