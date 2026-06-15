"""Parse the committed real outcomeMeta sample (verify against live-captured data)."""

import json
from pathlib import Path

from hip4 import meta

SAMPLE = Path(__file__).resolve().parent.parent / "samples" / "outcomeMeta.json"


def _load():
    return json.loads(SAMPLE.read_text())


def test_two_rows_per_binary_outcome():
    data = _load()
    rows = meta.parse_markets(data, first_seen="2026-06-15T00:00:00Z")
    # every outcome is binary -> exactly 2 rows each
    assert len(rows) == 2 * len(data["outcomes"])


def test_known_outcome_sides():
    rows = {r.coin: r for r in meta.parse_markets(_load(), first_seen="t")}
    # outcome 104 -> #1040 YES "Change", #1041 NO "No Change" (from live sample)
    yes = rows["#1040"]
    no = rows["#1041"]
    assert (yes.outcome_index, yes.side_index, yes.side) == (104, 0, "YES")
    assert (no.outcome_index, no.side_index, no.side) == (104, 1, "NO")
    assert yes.side_label == "Change"
    assert no.side_label == "No Change"
    assert yes.title == "June Fed rate change"


def test_question_grouping_and_fallback():
    rows = {r.coin: r for r in meta.parse_markets(_load(), first_seen="t")}
    # World Cup question 32 groups outcomes 172..219; fallback is 171.
    team = rows["#1720"]  # outcome 172, a grouped team
    assert team.question_id == 32
    assert team.question_name == "2026 World Cup Champion"
    assert team.is_fallback is False
    fb = rows["#1710"]  # outcome 171 = the fallback
    assert fb.is_fallback is True


def test_known_unknowns_are_null():
    row = meta.parse_markets(_load(), first_seen="t")[0]
    assert row.class_ is None
    assert row.expiry is None
    assert row.target_price is None
