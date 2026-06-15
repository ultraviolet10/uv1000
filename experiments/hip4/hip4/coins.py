"""#N coin notation <-> (outcome_index, side_index).

Domain contract (verified live against allMids, Jun 2026):
    N = 10 * outcome_index + side_index
    side_index even -> YES (first side),  odd -> NO (second side)
    YES mid + NO mid ~= 1.0;  YES mid = implied probability

Side index is a single digit (markets are binary: 0/1), so N // 10 = outcome and
N % 10 = side are unambiguous.
"""

from __future__ import annotations

YES = "YES"
NO = "NO"


def parse_coin(coin: str) -> tuple[int, int]:
    """'#1041' -> (outcome_index=104, side_index=1)."""
    if not coin.startswith("#"):
        raise ValueError(f"not a #N coin: {coin!r}")
    n = int(coin[1:])
    return n // 10, n % 10


def make_coin(outcome_index: int, side_index: int) -> str:
    """(104, 1) -> '#1041'."""
    if side_index < 0 or side_index > 9:
        raise ValueError(f"side_index out of range 0-9: {side_index}")
    return f"#{10 * outcome_index + side_index}"


def is_yes(side_index: int) -> bool:
    """Even side = YES (first side), odd = NO."""
    return side_index % 2 == 0


def side(side_index: int) -> str:
    return YES if is_yes(side_index) else NO


def yes_no_coins(outcome_index: int) -> tuple[str, str]:
    """The (YES, NO) coin pair for a binary outcome."""
    return make_coin(outcome_index, 0), make_coin(outcome_index, 1)


def is_outcome_coin(coin: str) -> bool:
    """True for HIP-4 outcome coins (start with '#'); perps/spot do not."""
    return coin.startswith("#")


def implied_probability(mid_px: float, side_index: int) -> float:
    """YES mid is the implied probability directly; NO mid is 1 - that."""
    return mid_px if is_yes(side_index) else 1.0 - mid_px
