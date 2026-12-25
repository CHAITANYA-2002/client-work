"""One connection API over two engines.

Local development and CI use the SQLite file built by the ETL. When
``DATABASE_URL`` is set, the same SQL runs on PostgreSQL: a thin layer
translates the few SQLite-only constructs the business endpoints use.
"""

from __future__ import annotations

import os
import re
import sqlite3
import threading
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "medtrova.db"

_pool = None
_pool_lock = threading.Lock()


def database_url() -> str:
    return os.getenv("DATABASE_URL", "")


def connect():
    """Open the business database. Callers use the sqlite3 connection API."""
    if database_url():
        from .demo_data import ensure_seeded

        pool = _get_pool()
        ensure_seeded(pool)
        return PgConnection(pool)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def connect_warehouse() -> sqlite3.Connection:
    """Open the clinical BI warehouse, which is always the read-only file."""
    immutable = "&immutable=1" if os.getenv("VERCEL") else ""
    conn = sqlite3.connect(f"{DB_PATH.as_uri()}?mode=ro{immutable}", uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def _get_pool():
    global _pool
    with _pool_lock:
        if _pool is None:
            from psycopg import ClientCursor
            from psycopg_pool import ConnectionPool

            _pool = ConnectionPool(
                database_url(), min_size=0, max_size=5, max_idle=60, timeout=15, open=True,
                check=ConnectionPool.check_connection, configure=_configure,
                kwargs={"cursor_factory": ClientCursor, "row_factory": _row_factory,
                        "prepare_threshold": None},
            )
        return _pool


def _configure(conn) -> None:
    from psycopg.types.numeric import FloatLoader

    conn.adapters.register_loader("numeric", FloatLoader)


class Row:
    """Read a result by position or by column name, like ``sqlite3.Row``."""

    __slots__ = ("_names", "_values")

    def __init__(self, names: tuple[str, ...], values: tuple):
        self._names = names
        self._values = values

    def __getitem__(self, key):
        return self._values[key if isinstance(key, int) else self._names.index(key)]

    def __iter__(self):
        return iter(self._values)

    def __len__(self) -> int:
        return len(self._values)

    def keys(self) -> list[str]:
        return list(self._names)


def _row_factory(cursor):
    names = tuple(column.name for column in cursor.description or ())
    return lambda values: Row(names, tuple(values))


@lru_cache(maxsize=512)
def to_postgres(sql: str) -> str:
    """Translate SQLite SQL. String literals stay untouched except for ``%``."""
    parts = re.split(r"('(?:[^']|'')*')", sql.replace("%", "%%"))
    for index in range(0, len(parts), 2):
        parts[index] = re.sub(r"\bGROUP_CONCAT\(", "string_agg(", re.sub(
            r"\bLIKE\b", "ILIKE", parts[index].replace("?", "%s")))
    # A one-argument date() is a type cast in PostgreSQL, so name the offset.
    return "".join(parts).replace("date('now')", "date('now','+0 days')")


class PgCursor:
    def __init__(self, cursor, lastrowid: int | None = None):
        self._cursor = cursor
        self.lastrowid = lastrowid

    @property
    def rowcount(self) -> int:
        return self._cursor.rowcount

    def fetchone(self):
        return self._cursor.fetchone()

    def fetchall(self):
        return self._cursor.fetchall()

    def __iter__(self):
        return iter(self._cursor)


class PgConnection:
    """The part of the sqlite3 connection API that the endpoints rely on."""

    def __init__(self, pool):
        self._pool = pool
        self._conn = pool.getconn()

    def execute(self, sql: str, args=()) -> PgCursor:
        statement = to_postgres(sql)
        # Every table's first column is its generated id.
        wants_id = statement.lstrip()[:6].upper() == "INSERT" and "RETURNING" not in statement.upper()
        if wants_id:
            statement += " RETURNING *"
        cursor = self._conn.execute(statement, tuple(args))
        if wants_id:
            row = cursor.fetchone()
            return PgCursor(cursor, row[0] if row else None)
        return PgCursor(cursor)

    def executemany(self, sql: str, rows) -> None:
        with self._conn.cursor() as cursor:
            cursor.executemany(to_postgres(sql), [tuple(row) for row in rows])

    def commit(self) -> None:
        self._conn.commit()

    def close(self) -> None:
        conn, self._conn = self._conn, None
        if conn is not None:
            self._pool.putconn(conn)  # rolls back anything not committed

    def __del__(self):
        # Endpoints that raise without closing must not drain the pool.
        try:
            self.close()
        except Exception:  # noqa: BLE001 - interpreter may be shutting down
            pass
