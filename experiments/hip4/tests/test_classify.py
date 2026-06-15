"""Classifier: prose keyword rules (committed sample) + structured priceBinary parse.

Structured priceBinary descriptions are NOT in the committed outcomeMeta.json
sample (Fed + World Cup only, 78 outcomes). The string used below is the real form
observed live 2026-06-15 via the `outcomeMeta` endpoint and is the verified contract:
    class:priceBinary|underlying:BTC|expiry:20260616-0600|targetPrice:65834|period:1d
"""

import json
from pathlib import Path

from hip4 import classify, meta
from hip4.meta import MarketRow

SAMPLE = Path(__file__).resolve().parent.parent / "samples" / "outcomeMeta.json"


def _rows():
    data = json.loads(SAMPLE.read_text())
    return {r.coin: r for r in meta.parse_markets(data, first_seen="t")}


def test_keyword_macro_fed():
    fed = _rows()["#1040"]  # "June Fed rate change"
    assert classify.classify(fed.title, fed.question_name, fed.description) == "macro"


def test_keyword_sports_world_cup():
    team = _rows()["#1720"]  # title "Algeria", question "2026 World Cup Champion"
    assert classify.classify(team.title, team.question_name, team.description) == "sports"


def test_title_alone_would_misclassify():
    # Guards the design choice: classifying on title alone fails (bare country name).
    team = _rows()["#1720"]
    assert classify._keyword_class(team.title.lower()) == "other"
    assert classify.classify(team.title, team.question_name, team.description) == "sports"


def test_structured_pricebinary_is_crypto():
    desc = "class:priceBinary|underlying:BTC|expiry:20260616-0600|targetPrice:65834|period:1d"
    assert classify.classify("Recurring", None, desc) == "crypto"


def test_structured_desc_parsed():
    kv = classify.parse_structured_desc(
        "class:priceBinary|underlying:ETH|expiry:20260616-0600|targetPrice:1719.9|period:1d"
    )
    assert kv == {
        "class": "priceBinary",
        "underlying": "ETH",
        "expiry": "20260616-0600",
        "targetPrice": "1719.9",
        "period": "1d",
    }


def test_prose_desc_is_not_structured():
    assert classify.parse_structured_desc("The market resolves to Change if ...") is None
    assert classify.parse_structured_desc(None) is None


def test_enrich_backfills_structured_fields():
    row = MarketRow(
        coin="#4010",
        outcome_index=401,
        side_index=0,
        side="YES",
        side_label="Yes",
        title="Recurring",
        question_id=None,
        question_name=None,
        is_fallback=False,
        quote_token="USDC",
        first_seen="t",
        description="class:priceBinary|underlying:BTC|expiry:20260616-0600|targetPrice:65834|period:1d",
    )
    out = classify.enrich_market(row)
    assert out.class_ == "crypto"
    assert out.underlying == "BTC"
    assert out.target_price == 65834.0
    assert out.period == "1d"
    assert out.expiry == "2026-06-16 06:00:00.000 UTC"


def test_override_beats_rules():
    fed = _rows()["#1040"]
    assert classify.enrich_market(fed, {"#1040": "other"}).class_ == "other"  # by coin
    assert classify.enrich_market(fed, {"104": "sports"}).class_ == "sports"  # by outcome_index


def test_unmatched_is_other():
    assert classify.classify("Some random event", None, "no keywords here") == "other"


def test_load_overrides_empty_template():
    # committed overrides.csv is a header-only template
    assert classify.load_overrides() == {}
