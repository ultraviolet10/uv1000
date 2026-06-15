"""Small shared helpers: CSV rendering + timestamp formatting for Dune."""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from typing import Any


def _fmt(value: Any) -> Any:
    if value is None:
        return ""  # empty cell -> NULL in Dune for nullable columns
    if isinstance(value, bool):
        return "true" if value else "false"  # Dune boolean wants lowercase
    return value


def rows_to_csv(rows: list[dict[str, Any]], columns: list[str]) -> str:
    """Render dict rows to CSV in exactly `columns` order (the table's schema)."""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=columns, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({c: _fmt(row.get(c)) for c in columns})
    return buf.getvalue()


def dune_ts(dt: datetime) -> str:
    """Format an aware datetime as a Dune-friendly timestamp string."""
    return dt.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S.000 UTC")


def floor_5min(dt: datetime) -> datetime:
    """Floor to the 5-minute snapshot grid so one (time, coin) per 5-min window."""
    return dt.replace(minute=(dt.minute // 5) * 5, second=0, microsecond=0)
