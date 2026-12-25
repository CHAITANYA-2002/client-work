"""Run the suite on SQLite by default, or on PostgreSQL when TEST_DATABASE_URL is set."""

import os

if os.getenv("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
    os.environ.setdefault("MEDTROVA_TOKEN_SECRET", "test-only-secret")
