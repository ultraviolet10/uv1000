"""Build hip4_snapshots rows from allMids (+ optional cached daily volume).

For #N coins we have mid_px (from allMids; YES mid = implied probability) and an
approximate day_ntl_vlm (from the hourly candle refresh, v*close). Perp-only
columns (funding, premium, oracle_px, mark_px, open_interest) stay NULL.
"""

from __future__ import annotations

from typing import Any

from . import coins


def build_snapshot_rows(
    outcome_mids: dict[str, str], time_str: str, day_ntl_vlm: dict[str, float] | None = None
) -> list[dict[str, Any]]:
    """One row per outcome coin at this snapshot timestamp."""
    day_ntl_vlm = day_ntl_vlm or {}
    rows: list[dict[str, Any]] = []
    for coin, mid in outcome_mids.items():
        rows.append(
            {
                "time": time_str,
                "coin": coin,
                "mid_px": float(mid),
                "day_ntl_vlm": day_ntl_vlm.get(coin),
                # everything else (perp-only / no #N source) -> NULL via the CSV writer
            }
        )
    return rows


def outcome_mids(all_mids: dict[str, str]) -> dict[str, str]:
    """Filter allMids down to #N outcome coins."""
    return {c: m for c, m in all_mids.items() if coins.is_outcome_coin(c)}
