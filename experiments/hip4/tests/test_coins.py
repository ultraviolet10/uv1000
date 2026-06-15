"""Verify the #N coin contract against real, known markets (L0001: verify the
parity convention, don't just trust the formula)."""

from hip4 import coins


def test_parse_and_make_roundtrip():
    # outcome 104 -> #1040 (YES/side 0), #1041 (NO/side 1). From live allMids.
    assert coins.parse_coin("#1040") == (104, 0)
    assert coins.parse_coin("#1041") == (104, 1)
    assert coins.make_coin(104, 0) == "#1040"
    assert coins.make_coin(104, 1) == "#1041"
    assert coins.yes_no_coins(142) == ("#1420", "#1421")


def test_side_parity():
    assert coins.is_yes(0) and not coins.is_yes(1)
    assert coins.side(0) == "YES"
    assert coins.side(1) == "NO"


def test_implied_probability():
    # Real sample: #1040 mid 0.0071, #1041 mid 0.9929 -> sum ~= 1.0.
    yes_mid, no_mid = 0.007115, 0.992885
    assert abs(coins.implied_probability(yes_mid, 0) - 0.007115) < 1e-9
    assert abs(coins.implied_probability(no_mid, 1) - 0.007115) < 1e-6
    assert abs(yes_mid + no_mid - 1.0) < 1e-6


def test_make_coin_rejects_multidigit_side():
    import pytest

    with pytest.raises(ValueError):
        coins.make_coin(104, 10)


def test_is_outcome_coin():
    assert coins.is_outcome_coin("#1040")
    assert not coins.is_outcome_coin("BTC")
