"""Stage 0: provision the five Dune tables. Idempotent (safe to re-run).

Schemas live in hip4/schemas.py (single source of truth shared with the poller's
CSV writer). Verified live: identical-schema re-create is a non-destructive no-op
(already_existed: true); a different schema 409s. So this never wipes data.
"""

from __future__ import annotations

from hip4.config import load_config
from hip4.dune_client import DuneClient
from hip4.schemas import TABLES


def main() -> None:
    config = load_config()
    client = DuneClient(config.dune_key, config.dune_namespace)
    print(f"Creating {len(TABLES)} tables under namespace '{config.dune_namespace}'\n")
    for table, description, schema in TABLES:
        status = client.create_table(table, schema, description=description)
        mark = "+" if status == "created" else "="
        print(f"  [{mark}] {client.fqn(table):40s} {status}  ({len(schema)} cols)")
    print("\ndone. Query any table as the fqn above (empty).")


if __name__ == "__main__":
    main()
