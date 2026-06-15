"""The poller: one idempotent cycle, plus a dual-cadence loop around it.

Cadence:
- every cycle (5 min): snapshot (allMids -> mid_px) + settlement diff (free).
- hourly: metadata sync (outcomeMeta -> new hip4_markets) + candle volume refresh.

Idempotency = Option B (append-only + poller-side guard). The snapshot key is the
floored timestamp T; if T is already in the committed list, the cycle skips the
insert. Markets dedupe on coin; settlements dedupe on outcome_index. All guards
live in hip4_state.json, written atomically.

Dependencies (hl, dune, now) are injected so tests exercise the whole cycle with
fakes and zero network.
"""

from __future__ import annotations

import argparse
import time
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from . import classify, meta, settlements, snapshots
from .config import load_config
from .dune_client import DuneClient
from .hl_client import HlClient, HlError
from .schemas import COLUMNS
from .state import STATE_PATH, load_state, save_state
from .util import dune_ts, floor_5min, rows_to_csv

SNAPSHOT_INTERVAL_S = 300
COMMITTED_KEEP = 300  # ~1 day of 5-min snapshot timestamps retained for dedupe


def _utcnow() -> datetime:
    return datetime.now(UTC)


@dataclass
class PollerDeps:
    hl: HlClient
    dune: DuneClient
    state_path: Path = STATE_PATH
    now: Callable[[], datetime] = _utcnow
    candle_limit: int | None = None  # cap per-cycle candle fetches (None = all)


@dataclass
class CycleSummary:
    time: str
    snapshot_rows: int = 0
    snapshot_skipped: bool = False
    new_markets: int = 0
    settlements: int = 0
    hourly: bool = False
    errors: list[str] = field(default_factory=list)


def run_cycle(deps: PollerDeps, *, do_hourly: bool = False) -> CycleSummary:
    """One pipeline tick. Safe to call repeatedly: re-running the same timestamp
    is a no-op for snapshots; markets/settlements dedupe on their keys."""
    now = deps.now()
    t_str = dune_ts(floor_5min(now))
    summary = CycleSummary(time=t_str, hourly=do_hourly)
    state = load_state(deps.state_path)

    all_mids = deps.hl.all_mids()
    mids = snapshots.outcome_mids(all_mids)

    # --- snapshot (Option B idempotency guard) ---
    committed: list[str] = state.get("committed_snapshot_times", [])
    if t_str in committed:
        summary.snapshot_skipped = True
    else:
        rows = snapshots.build_snapshot_rows(mids, t_str, state.get("day_ntl_vlm"))
        if rows:
            deps.dune.insert_csv("hip4_snapshots", rows_to_csv(rows, COLUMNS["hip4_snapshots"]))
        committed = (committed + [t_str])[-COMMITTED_KEEP:]
        state["committed_snapshot_times"] = committed
        summary.snapshot_rows = len(rows)

    # keep last-seen mids for ALL coins ever seen (settlement reads these)
    last_mids: dict[str, str] = state.get("last_mids", {})
    last_mids.update(mids)
    state["last_mids"] = last_mids

    prev_active: list[str] = state.get("active_coins", [])
    current_active = list(mids.keys())

    # --- settlement diff (free; every cycle for promptness) ---
    titles = {int(k): v for k, v in state.get("titles", {}).items()}
    already_settled = set(state.get("settled_outcomes", []))
    settle_rows = settlements.detect_settlements(
        prev_active,
        current_active,
        last_mids,
        settled_at=t_str,
        already_settled=already_settled,
        titles=titles,
    )
    if settle_rows:
        deps.dune.insert_csv(
            "hip4_settlements", rows_to_csv(settle_rows, COLUMNS["hip4_settlements"])
        )
        already_settled |= {r["outcome_index"] for r in settle_rows}
        state["settled_outcomes"] = sorted(already_settled)
        summary.settlements = len(settle_rows)

    # --- hourly: metadata sync + candle volume refresh ---
    if do_hourly:
        _hourly_sync(deps, state, current_active, t_str, summary)

    state["active_coins"] = current_active
    save_state(state, deps.state_path)
    return summary


def _hourly_sync(
    deps: PollerDeps, state: dict[str, Any], active: list[str], t_str: str, summary: CycleSummary
) -> None:
    # metadata: full-refresh the small (~276-row), fully re-derivable markets
    # dimension. Enrichment (class + structured fields) mutates every row and Dune
    # has no UPDATE, so the only way to backfill existing rows is clear + reinsert
    # all. Naturally idempotent (no per-coin guard). Brief empty window mid-refresh
    # is tolerable: markets re-derive next hour; snapshots/settlements are untouched.
    outcome_meta = deps.hl.outcome_meta()
    overrides = classify.load_overrides()
    market_rows = [
        classify.enrich_market(r, overrides)
        for r in meta.parse_markets(outcome_meta, first_seen=t_str)
    ]
    if market_rows:
        # preserve true first_seen per coin across refreshes (else a reinsert would
        # silently reset it to "now" -- semantic drift on a real signal).
        fs_map = state.get("first_seen", {})
        known = set(state.get("known_market_coins", []))
        all_coins = {r.coin for r in market_rows}
        summary.new_markets = len(all_coins - known)  # informational: newly-seen coins
        out_rows = []
        for r in market_rows:
            fs = fs_map.get(r.coin, t_str)
            fs_map[r.coin] = fs
            out_rows.append(meta.market_row_to_dict(replace(r, first_seen=fs)))
        deps.dune.clear("hip4_markets")
        deps.dune.insert_csv("hip4_markets", rows_to_csv(out_rows, COLUMNS["hip4_markets"]))
        state["first_seen"] = fs_map
        state["known_market_coins"] = sorted(all_coins)
    # remember titles for settlement rows (outcome_index -> title)
    titles = state.get("titles", {})
    for r in market_rows:
        titles[str(r.outcome_index)] = r.title
    state["titles"] = titles

    # candle volume refresh (approx notional = v * close). Capped for politeness.
    coins_to_fetch = active if deps.candle_limit is None else active[: deps.candle_limit]
    day_vol = state.get("day_ntl_vlm", {})
    for coin in coins_to_fetch:
        try:
            candles = deps.hl.candles(coin)
        except HlError as err:
            summary.errors.append(f"candle {coin}: {err}")
            continue
        if candles:
            last = candles[-1]
            day_vol[coin] = round(float(last["v"]) * float(last["c"]), 2)
    state["day_ntl_vlm"] = day_vol


def loop(deps: PollerDeps) -> None:  # pragma: no cover - the long-running entrypoint
    """Run forever on the 5-min grid; promote one cycle per hour to hourly work.
    A cycle that raises HlError is logged and skipped (never crash the loop)."""
    last_hour = -1
    while True:
        now = deps.now()
        do_hourly = now.hour != last_hour
        try:
            summary = run_cycle(deps, do_hourly=do_hourly)
            if do_hourly:
                last_hour = now.hour
            print(summary)
        except HlError as err:
            print(f"cycle skipped (HL error): {err}")
        time.sleep(SNAPSHOT_INTERVAL_S)


def main() -> None:  # pragma: no cover
    parser = argparse.ArgumentParser(description="HIP-4 poller")
    parser.add_argument("--once", action="store_true", help="run one cycle and exit")
    parser.add_argument("--hourly", action="store_true", help="force hourly work this run")
    parser.add_argument("--candle-limit", type=int, default=None, help="cap candle fetches")
    args = parser.parse_args()

    config = load_config()
    deps = PollerDeps(
        hl=HlClient(),
        dune=DuneClient(config.dune_key, config.dune_namespace),
        candle_limit=args.candle_limit,
    )
    if args.once:
        print(run_cycle(deps, do_hourly=args.hourly))
    else:
        loop(deps)


if __name__ == "__main__":
    main()
