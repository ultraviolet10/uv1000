"""Enrich hip4_markets rows with a topic `class` (+ structured fields HL serves).

Three-tier precedence, most -> least authoritative:
  1. overrides.csv  -- hand corrections, keyed by coin OR outcome_index
  2. structured desc -- HL's pipe-delimited `class:..|underlying:..|..` (priceBinary)
  3. keyword rules  -- over question_name + title + prose description

VERIFIED LIVE (overrides the committed sample AND the Stage-1 handoff note that
"description is prose, not pipe-delimited"): SOME outcomeMeta descriptions ARE
pipe-delimited structured metadata, e.g.
    class:priceBinary|underlying:BTC|expiry:20260616-0600|targetPrice:65834|period:1d
The committed sample (Fed + World Cup only, 78 outcomes) showed prose; live
priceBinary crypto markets do not. The committed sample was a stale partial
contract -- re-verified against the live `outcomeMeta` 2026-06-15. So we parse the
structured form when present (authoritative) and fall back to keywords otherwise.

Topic taxonomy (user decision): crypto | macro | sports | other. `other` keeps the
unmatched bucket visible rather than silently misfiling.
"""

from __future__ import annotations

import contextlib
import csv
import re
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path

from .meta import MarketRow
from .util import dune_ts

CLASSES = ("crypto", "macro", "sports", "other")

OVERRIDES_PATH = Path(__file__).resolve().parent / "overrides.csv"

# Keyword rules: ordered, first class with any pattern hit wins. Short tokens use
# word boundaries (\b) so "sol"/"fed"/"cpi" do not match inside unrelated prose.
_RULES: list[tuple[str, list[str]]] = [
    (
        "sports",
        [
            r"world cup",
            r"\bvs\b",
            r"\bmatch\b",
            r"champion",
            r"playoff",
            r"super bowl",
            r"\bnba\b",
            r"\bnfl\b",
            r"premier league",
            r"\buefa\b",
            r"\bfifa\b",
            r"grand prix",
            r"\bf1\b",
        ],
    ),
    (
        "macro",
        [
            r"\bfed\b",
            r"\bfomc\b",
            r"interest rate",
            r"rate change",
            r"rate cut",
            r"rate hike",
            r"\bcpi\b",
            r"inflation",
            r"\bgdp\b",
            r"unemployment",
            r"jobs report",
            r"nonfarm",
            r"\becb\b",
            r"federal funds",
        ],
    ),
    (
        "crypto",
        [
            r"\bbtc\b",
            r"bitcoin",
            r"\beth\b",
            r"ethereum",
            r"\bsol\b",
            r"solana",
            r"\bhype\b",
            r"\bcrypto\b",
            r"\bxrp\b",
            r"\bdoge\b",
        ],
    ),
]


def parse_structured_desc(description: str | None) -> dict[str, str] | None:
    """Parse HL's `key:value|key:value` description. Returns None if not that form."""
    if not description or not description.startswith("class:"):
        return None
    kv: dict[str, str] = {}
    for part in description.split("|"):
        if ":" not in part:
            return None  # malformed -> treat as prose, not structured
        key, value = part.split(":", 1)
        kv[key.strip()] = value.strip()
    return kv


def _parse_expiry(raw: str | None) -> str | None:
    """HL expiry `YYYYMMDD-HHMM` (UTC) -> Dune timestamp string. None if unparseable."""
    if not raw:
        return None
    try:
        dt = datetime.strptime(raw, "%Y%m%d-%H%M").replace(tzinfo=UTC)
    except ValueError:
        return None
    return dune_ts(dt)


def _topic_from_structured(kv: dict[str, str]) -> str | None:
    """Map HL's market-structure class to our topic taxonomy. priceBinary markets
    are crypto today (all live underlyings are BTC/ETH/SOL/HYPE). Documented
    assumption: revisit if a non-crypto priceBinary underlying appears -- the
    `underlying` column we capture makes that auditable."""
    if kv.get("class") == "priceBinary":
        return "crypto"
    return None  # unknown structured class -> let keyword rules try


def _keyword_class(text: str) -> str:
    t = text.lower()
    for cls, patterns in _RULES:
        if any(re.search(p, t) for p in patterns):
            return cls
    return "other"


def classify(title: str | None, question_name: str | None, description: str | None) -> str:
    """Topic class for a market. Structured desc is authoritative; else keywords."""
    kv = parse_structured_desc(description)
    if kv is not None:
        topic = _topic_from_structured(kv)
        if topic is not None:
            return topic
    return _keyword_class(f"{question_name or ''} {title or ''} {description or ''}")


def load_overrides(path: Path = OVERRIDES_PATH) -> dict[str, str]:
    """Read overrides.csv -> {coin-or-outcome_index : class}. Missing file -> {}."""
    if not path.exists():
        return {}
    out: dict[str, str] = {}
    with path.open(newline="") as fh:
        for row in csv.DictReader(fh):
            key = (row.get("coin") or row.get("outcome_index") or "").strip()
            cls = (row.get("class") or "").strip()
            if key and cls:
                out[key] = cls
    return out


def enrich_market(row: MarketRow, overrides: dict[str, str] | None = None) -> MarketRow:
    """Return a copy of `row` with class_ (+ structured fields when present) filled.

    Precedence for class: overrides.csv > structured desc > keyword rules.
    Structured priceBinary markets also backfill underlying/target_price/period/expiry.
    """
    overrides = overrides or {}
    underlying = row.underlying
    target_price = row.target_price
    period = row.period
    expiry = row.expiry

    kv = parse_structured_desc(row.description)
    if kv is not None:
        underlying = kv.get("underlying") or underlying
        period = kv.get("period") or period
        if "targetPrice" in kv:
            with contextlib.suppress(ValueError):
                target_price = float(kv["targetPrice"])
        expiry = _parse_expiry(kv.get("expiry")) or expiry

    cls = classify(row.title, row.question_name, row.description)

    # overrides win: try coin first (one side), then outcome_index (both sides).
    override = overrides.get(row.coin) or overrides.get(str(row.outcome_index))
    if override:
        cls = override

    return replace(
        row,
        class_=cls,
        underlying=underlying,
        target_price=target_price,
        period=period,
        expiry=expiry,
    )
