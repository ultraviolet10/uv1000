"""Settlement capture by disappearance.

Settled markets vanish from the API, so we detect settlement as: an outcome that
was active last cycle is no longer active now. Its settlement price is the
last-seen mid (held in hip4_state.json) -> method 'last_mid_heuristic'. Upgraded
to authoritative once fills land (Stage 4).
"""

from __future__ import annotations

from typing import Any

from . import coins


def active_outcomes(active_coins: list[str]) -> set[int]:
    """The set of outcome indices currently trading."""
    return {coins.parse_coin(c)[0] for c in active_coins if coins.is_outcome_coin(c)}


def detect_settlements(
    prev_active_coins: list[str],
    current_active_coins: list[str],
    last_mids: dict[str, str],
    *,
    settled_at: str,
    already_settled: set[int],
    titles: dict[int, str] | None = None,
) -> list[dict[str, Any]]:
    """Outcomes that disappeared since last cycle (and aren't already settled)."""
    titles = titles or {}
    vanished = active_outcomes(prev_active_coins) - active_outcomes(current_active_coins)
    vanished -= already_settled
    rows: list[dict[str, Any]] = []
    for oi in sorted(vanished):
        yes_coin, no_coin = coins.yes_no_coins(oi)
        yes_mid = last_mids.get(yes_coin)
        no_mid = last_mids.get(no_coin)
        yes_f = float(yes_mid) if yes_mid is not None else None
        no_f = float(no_mid) if no_mid is not None else None
        winning = None
        if yes_f is not None:
            winning = "YES" if yes_f >= 0.5 else "NO"  # implied-prob heuristic
        rows.append(
            {
                "outcome_index": oi,
                "title": titles.get(oi),
                "settled_at": settled_at,
                "winning_side": winning,
                "final_yes_mid": yes_f,
                "final_no_mid": no_f,
                "method": "last_mid_heuristic",
            }
        )
    return rows
