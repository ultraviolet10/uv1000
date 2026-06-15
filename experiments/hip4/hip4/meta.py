"""Parse outcomeMeta -> hip4_markets rows.

Stores the API faithfully (decision: 'store raw, enrich later'). The verified
outcomeMeta shape (NOT the spec's stale pipe-delimited claim):

    {
      "outcomes":  [{outcome:int, name, description(prose), sideSpecs:[{name}*2], quoteToken}],
      "questions": [{question:int, name, namedOutcomes:[outcome_int], fallbackOutcome, ...}]
    }

A "question" groups many binary outcomes (e.g. World Cup champion -> one outcome
per team + a fallback). class / expiry / target_price / underlying / period are
NOT served -> left None for later enrichment.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from . import coins


@dataclass(frozen=True)
class MarketRow:
    coin: str
    outcome_index: int
    side_index: int
    side: str  # YES | NO
    side_label: str | None  # raw sideSpec name
    title: str
    question_id: int | None
    question_name: str | None
    is_fallback: bool
    quote_token: str | None
    first_seen: str
    # raw prose/structured description; kept for classify.py, NOT a markets column
    description: str | None = None
    # known-unknowns (not API-served): enrich later
    class_: str | None = None
    underlying: str | None = None
    target_price: float | None = None
    period: str | None = None
    expiry: str | None = None
    deploy_type: str | None = None
    deployer: str | None = None


def _question_index(questions: list[dict[str, Any]]) -> dict[int, tuple[int, str, bool]]:
    """outcome_index -> (question_id, question_name, is_fallback)."""
    out: dict[int, tuple[int, str, bool]] = {}
    for q in questions:
        qid, qname = q["question"], q["name"]
        fallback = q.get("fallbackOutcome")
        for oi in q.get("namedOutcomes") or []:
            out[oi] = (qid, qname, oi == fallback)
        if fallback is not None:
            out[fallback] = (qid, qname, True)  # fallback may sit outside namedOutcomes
    return out


def market_row_to_dict(r: MarketRow) -> dict[str, Any]:
    """To hip4_markets column names (note: class_ -> 'class')."""
    return {
        "coin": r.coin,
        "outcome_index": r.outcome_index,
        "side_index": r.side_index,
        "side": r.side,
        "side_label": r.side_label,
        "title": r.title,
        "question_id": r.question_id,
        "question_name": r.question_name,
        "is_fallback": r.is_fallback,
        "quote_token": r.quote_token,
        "class": r.class_,
        "underlying": r.underlying,
        "target_price": r.target_price,
        "period": r.period,
        "expiry": r.expiry,
        "deploy_type": r.deploy_type,
        "deployer": r.deployer,
        "first_seen": r.first_seen,
    }


def parse_markets(outcome_meta: dict[str, Any], first_seen: str) -> list[MarketRow]:
    """Expand each outcome into one MarketRow per side (binary -> 2 rows)."""
    q_index = _question_index(outcome_meta.get("questions") or [])
    rows: list[MarketRow] = []
    for o in outcome_meta.get("outcomes") or []:
        oi = o["outcome"]
        side_specs = o.get("sideSpecs") or []
        qid, qname, is_fb = q_index.get(oi, (None, None, False))
        for si, spec in enumerate(side_specs):
            rows.append(
                MarketRow(
                    coin=coins.make_coin(oi, si),
                    outcome_index=oi,
                    side_index=si,
                    side=coins.side(si),
                    side_label=spec.get("name"),
                    title=o.get("name", ""),
                    question_id=qid,
                    question_name=qname,
                    is_fallback=is_fb,
                    quote_token=o.get("quoteToken"),
                    first_seen=first_seen,
                    description=o.get("description"),
                )
            )
    return rows
