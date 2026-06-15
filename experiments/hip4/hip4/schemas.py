"""Single source of truth for the Dune table schemas.

Both provisioning (create_tables.py) and ingestion (CSV column order in the poller)
import from here, so the created schema and the inserted columns can never drift.

Design notes (teach/lessons/0002):
- GRAIN + KEY are the expensive-to-change decisions, pinned deliberately.
- class/underlying/target_price/period/expiry/deploy_type/deployer are nullable
  known-unknowns: not API-served (verified live); columns exist now so enrichment
  is a later UPDATE, not a migration.
- hip4_snapshots mirrors Dune's curated hyperliquid.market_data column-for-column
  so a future migration is a one-line FROM swap (perp-only cols NULL for #N).
  TODO(stage2): confirm the curated column list before the swap is attempted.
"""

from __future__ import annotations

from typing import Any

Column = dict[str, Any]


def col(name: str, type_: str, *, nullable: bool = True) -> Column:
    return {"name": name, "type": type_, "nullable": nullable}


# (table_name, description, schema). Order: dimension, facts, then later-stage tables.
TABLES: list[tuple[str, str, list[Column]]] = [
    (
        "hip4_markets",
        "HIP-4 outcome markets dimension. Grain: one row per #N side, tagged with "
        "its question grouping. From outcomeMeta (api.hyperliquid.xyz only).",
        [
            col("coin", "varchar", nullable=False),  # KEY
            col("outcome_index", "integer", nullable=False),
            col("side_index", "integer", nullable=False),
            col("side", "varchar"),  # YES | NO (from side_index parity)
            col("side_label", "varchar"),  # raw sideSpec name (e.g. "Change")
            col("title", "varchar"),  # outcome name
            col("question_id", "integer"),  # grouping (null for standalone)
            col("question_name", "varchar"),
            col("is_fallback", "boolean"),
            col("quote_token", "varchar"),
            # --- known-unknowns: nullable now, enrich later ---
            col("class", "varchar"),
            col("underlying", "varchar"),
            col("target_price", "double"),
            col("period", "varchar"),
            col("expiry", "timestamp"),
            col("deploy_type", "varchar"),  # TODO: not API-served
            col("deployer", "varchar"),  # TODO: not API-served
            col("first_seen", "timestamp"),
        ],
    ),
    (
        "hip4_snapshots",
        "HIP-4 time-series facts. Grain: one row per (time, coin). Mirrors "
        "hyperliquid.market_data column-for-column; perp-only cols NULL for #N.",
        [
            col("time", "timestamp", nullable=False),  # KEY part 1
            col("coin", "varchar", nullable=False),  # KEY part 2
            col("funding", "double"),  # perp-only -> NULL
            col("open_interest", "double"),  # no #N source -> NULL
            col("prev_day_px", "double"),
            col("day_ntl_vlm", "double"),  # approx notional from candle (v*close)
            col("premium", "double"),  # perp-only -> NULL
            col("oracle_px", "double"),  # perp-only -> NULL
            col("mark_px", "double"),  # perp mark; NULL for #N (we only have mid)
            col("mid_px", "double"),  # from allMids; YES mid = implied probability
            col("impact_bid_px", "double"),
            col("impact_ask_px", "double"),
        ],
    ),
    (
        "hip4_settlements",
        "HIP-4 terminal facts. Grain: one row per settled outcome. method starts "
        "'last_mid_heuristic'; upgraded to authoritative once fills land (Stage 4).",
        [
            col("outcome_index", "integer", nullable=False),  # KEY
            col("title", "varchar"),
            col("underlying", "varchar"),
            col("class", "varchar"),
            col("expiry", "timestamp"),
            col("settled_at", "timestamp"),
            col("winning_side", "varchar"),
            col("final_yes_mid", "double"),
            col("final_no_mid", "double"),
            col("method", "varchar"),
        ],
    ),
    (
        "hip4_fills_daily",
        "Daily fill aggregates (Stage 4). Grain: (day, coin, builder_code). Empty "
        "until the fills pipeline lands; columns may be refined before then.",
        [
            col("day", "timestamp", nullable=False),
            col("coin", "varchar", nullable=False),
            col("builder_code", "varchar"),
            col("trade_count", "integer"),
            col("volume_base", "double"),
            col("volume_usd", "double"),
            col("unique_traders", "integer"),
            col("builder_fees", "double"),
        ],
    ),
    (
        "pk_volumes",
        "Reference weekly venue volumes (Stage 3) for the cross-venue share chart. "
        "Grain: (week, venue, category). Kalshi/Polymarket from public sources.",
        [
            col("week", "timestamp", nullable=False),
            col("venue", "varchar", nullable=False),
            col("category", "varchar"),
            col("notional_usd", "double"),
            col("contracts", "double"),
            col("source", "varchar"),
        ],
    ),
]

# table_name -> ordered column names. The CSV writer uses this so inserts always
# match the created schema exactly.
COLUMNS: dict[str, list[str]] = {name: [c["name"] for c in schema] for name, _, schema in TABLES}
