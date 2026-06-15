"""Poller cycle behaviour: idempotency, settlement-by-disappearance, hourly dedupe.

Uses fake hl/dune clients injected through PollerDeps (the seams) so the whole
cycle runs with no network.
"""

from datetime import UTC, datetime, timedelta

from hip4.poller import PollerDeps, run_cycle

T1 = datetime(2026, 6, 15, 12, 0, 0, tzinfo=UTC)


class FakeHl:
    def __init__(self, mids, outcome_meta=None, candles=None):
        self._mids = mids
        self._meta = outcome_meta or {"outcomes": [], "questions": []}
        self._candles = candles or []

    def set_mids(self, mids):
        self._mids = mids

    def all_mids(self):
        return dict(self._mids)

    def outcome_meta(self):
        return self._meta

    def candles(self, coin, interval="1d", start_time=0):
        return self._candles


class FakeDune:
    def __init__(self):
        self.inserts = []  # (table, csv) per call
        self.clears = []  # table per clear call

    def insert_csv(self, table, csv_data):
        self.inserts.append((table, csv_data))
        return {"ok": True}

    def clear(self, table):
        self.clears.append(table)


def _data_rows(csv_text):
    lines = [ln for ln in csv_text.strip().splitlines() if ln]
    return max(0, len(lines) - 1)  # minus header


def _rows_for(dune, table):
    return sum(_data_rows(csv) for t, csv in dune.inserts if t == table)


def _deps(hl, dune, tmp_path, now):
    return PollerDeps(hl=hl, dune=dune, state_path=tmp_path / "state.json", now=lambda: now)


# --- idempotency: the headline Stage-1 guarantee ---


def test_snapshot_idempotent_on_rerun(tmp_path):
    hl = FakeHl({"#1040": "0.3", "#1041": "0.7", "BTC": "64000"})
    dune = FakeDune()
    deps = _deps(hl, dune, tmp_path, T1)

    s1 = run_cycle(deps)
    assert s1.snapshot_rows == 2 and not s1.snapshot_skipped

    s2 = run_cycle(deps)  # exact same timestamp -> must be a no-op for snapshots
    assert s2.snapshot_skipped and s2.snapshot_rows == 0

    # the whole point: running the cycle twice did NOT duplicate rows on Dune
    assert _rows_for(dune, "hip4_snapshots") == 2


def test_new_timestamp_inserts_again(tmp_path):
    hl = FakeHl({"#1040": "0.3", "#1041": "0.7"})
    dune = FakeDune()
    run_cycle(_deps(hl, dune, tmp_path, T1))
    run_cycle(_deps(hl, dune, tmp_path, T1 + timedelta(minutes=10)))
    assert _rows_for(dune, "hip4_snapshots") == 4  # two distinct timestamps


def test_only_outcome_coins_snapshotted(tmp_path):
    hl = FakeHl({"#1040": "0.3", "BTC": "64000", "ETH": "3000"})
    dune = FakeDune()
    s = run_cycle(_deps(hl, dune, tmp_path, T1))
    assert s.snapshot_rows == 1  # BTC/ETH excluded


# --- settlement by disappearance ---


def test_settlement_detected_on_vanish(tmp_path):
    hl = FakeHl({"#1420": "0.8", "#1421": "0.2"})
    dune = FakeDune()
    state_path = tmp_path / "state.json"

    run_cycle(PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1))
    hl.set_mids({})  # the market vanished
    s2 = run_cycle(
        PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1 + timedelta(minutes=5))
    )

    assert s2.settlements == 1
    settle_csv = next(csv for t, csv in dune.inserts if t == "hip4_settlements")
    assert "142" in settle_csv  # outcome_index
    assert "YES" in settle_csv  # 0.8 >= 0.5 -> YES wins
    assert "last_mid_heuristic" in settle_csv


def test_settlement_not_duplicated(tmp_path):
    hl = FakeHl({"#1420": "0.8", "#1421": "0.2"})
    dune = FakeDune()
    state_path = tmp_path / "state.json"
    run_cycle(PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1))
    hl.set_mids({})
    run_cycle(
        PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1 + timedelta(minutes=5))
    )
    s3 = run_cycle(
        PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1 + timedelta(minutes=10))
    )
    assert s3.settlements == 0  # already settled, not re-emitted


# --- hourly metadata: clear + reinsert full-refresh + enrichment ---

_FED_META = {
    "outcomes": [
        {
            "outcome": 104,
            "name": "Fed",
            "sideSpecs": [{"name": "Change"}, {"name": "No"}],
            "quoteToken": "USDC",
        }
    ],
    "questions": [],
}


def test_hourly_full_refresh_clears_then_reinserts(tmp_path):
    hl = FakeHl({"#1040": "0.3", "#1041": "0.7"}, outcome_meta=_FED_META)
    dune = FakeDune()
    state_path = tmp_path / "state.json"

    s1 = run_cycle(
        PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1), do_hourly=True
    )
    assert s1.new_markets == 2  # both coins newly-seen

    s2 = run_cycle(
        PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1 + timedelta(hours=1)),
        do_hourly=True,
    )
    assert s2.new_markets == 0  # no NEW coins, but still re-derived

    # full-refresh: a clear precedes a reinsert each hourly run, all rows every time
    assert dune.clears.count("hip4_markets") == 2
    assert _rows_for(dune, "hip4_markets") == 4  # 2 rows reinserted both times


def test_hourly_populates_class(tmp_path):
    hl = FakeHl({"#1040": "0.3", "#1041": "0.7"}, outcome_meta=_FED_META)
    dune = FakeDune()
    run_cycle(_deps(hl, dune, tmp_path, T1), do_hourly=True)
    markets_csv = next(csv for t, csv in dune.inserts if t == "hip4_markets")
    assert "macro" in markets_csv  # "Fed" -> macro via keyword rules


def test_first_seen_preserved_across_refresh(tmp_path):
    hl = FakeHl({"#1040": "0.3", "#1041": "0.7"}, outcome_meta=_FED_META)
    dune = FakeDune()
    state_path = tmp_path / "state.json"
    run_cycle(PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1), do_hourly=True)
    run_cycle(
        PollerDeps(hl=hl, dune=dune, state_path=state_path, now=lambda: T1 + timedelta(hours=1)),
        do_hourly=True,
    )
    # the SECOND insert must still carry the original (12:00) first_seen, not 13:00
    second_markets_csv = [csv for t, csv in dune.inserts if t == "hip4_markets"][-1]
    assert "2026-06-15 12:00:00.000 UTC" in second_markets_csv
    assert "2026-06-15 13:00:00.000 UTC" not in second_markets_csv
