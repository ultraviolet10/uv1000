"""Dune Table Management API client (create / insert / clear).

Idempotent create: re-running create_tables.py must be safe, so an
already-exists response is treated as success, not an error.

Note (drives the Stage-1 idempotency lesson L0003): Dune's table API offers
`clear` (wipe the whole table) and DELETE (drop it) but NO row-level
delete-by-predicate. So "delete today's partition then re-insert" is not natively
possible; the choices are clear-all+reinsert or poller-side dedupe.
"""

from __future__ import annotations

from typing import Any

import requests

from .config import DUNE_API_BASE
from .schemas import Column


class DuneError(Exception):
    name = "DuneError"


class DuneClient:
    def __init__(
        self, key: str, namespace: str, *, session: requests.Session | None = None
    ) -> None:
        self._namespace = namespace
        self._session = session or requests.Session()
        self._session.headers.update({"X-Dune-Api-Key": key})

    @property
    def namespace(self) -> str:
        return self._namespace

    def fqn(self, table: str) -> str:
        return f"dune.{self._namespace}.{table}"

    def create_table(
        self, table: str, schema: list[Column], *, description: str = "", is_private: bool = False
    ) -> str:
        """Create one table. Returns 'created' or 'exists'. Raises on real errors.

        Verified live (Dune docs are wrong here): identical-schema re-create is an
        idempotent no-op (HTTP 200, body `already_existed: true`); a DIFFERENT
        schema returns 409. So create never replaces/wipes an existing table.
        """
        resp = self._session.post(
            f"{DUNE_API_BASE}/table/create",
            json={
                "namespace": self._namespace,
                "table_name": table,
                "description": description,
                "is_private": is_private,
                "schema": schema,
            },
            timeout=30,
        )
        if resp.status_code < 400:
            body = resp.json()
            return "exists" if body.get("already_existed") else "created"
        msg = resp.text.lower()
        if "already exist" in msg or resp.status_code == 409:
            return "exists"
        raise DuneError(f"create {table} failed: HTTP {resp.status_code}: {resp.text[:300]}")

    def insert_csv(self, table: str, csv_data: bytes | str) -> dict[str, Any]:
        """Append CSV rows. One call per table per cycle (rate-limit hygiene)."""
        data = csv_data.encode() if isinstance(csv_data, str) else csv_data
        resp = self._session.post(
            f"{DUNE_API_BASE}/table/{self._namespace}/{table}/insert",
            data=data,
            headers={"Content-Type": "text/csv"},
            timeout=60,
        )
        if resp.status_code >= 400:
            raise DuneError(f"insert {table} failed: HTTP {resp.status_code}: {resp.text[:300]}")
        return resp.json()

    def clear(self, table: str) -> None:
        """Wipe ALL rows (whole-table; Dune has no partition delete)."""
        resp = self._session.post(
            f"{DUNE_API_BASE}/table/{self._namespace}/{table}/clear", timeout=30
        )
        if resp.status_code >= 400:
            raise DuneError(f"clear {table} failed: HTTP {resp.status_code}: {resp.text[:300]}")
