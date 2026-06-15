"""Capture raw Hyperliquid info responses into samples/ as contract evidence.

Deliberately hits the API directly (not via hl_client) so the saved samples are an
independent record of the real contract. If our client drifts from reality, these
samples catch it. Re-run with `just hip4 samples`.
"""

from __future__ import annotations

import json
from pathlib import Path

import requests

from .config import HL_INFO_URL

SAMPLES_DIR = Path(__file__).resolve().parent.parent / "samples"

# A representative outcome coin for per-coin endpoints. #1040 = outcome 104 / side 0.
SAMPLE_COIN = "#1040"

# (filename, request body). Each documents one endpoint we integrate or evaluated.
REQUESTS: list[tuple[str, dict]] = [
    ("allMids.json", {"type": "allMids"}),
    ("outcomeMeta.json", {"type": "outcomeMeta"}),
    # Evaluated and REJECTED as the volume/OI source: contains zero #N coins.
    ("metaAndAssetCtxs.json", {"type": "metaAndAssetCtxs"}),
    # The actual volume source for #N coins: candles carry v (volume) + n (trades).
    (
        "candleSnapshot.json",
        {"type": "candleSnapshot", "req": {"coin": SAMPLE_COIN, "interval": "1d", "startTime": 0}},
    ),
]


def capture() -> None:
    SAMPLES_DIR.mkdir(exist_ok=True)
    session = requests.Session()
    for filename, body in REQUESTS:
        resp = session.post(HL_INFO_URL, json=body, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        out = SAMPLES_DIR / filename
        out.write_text(json.dumps(data, indent=1))
        size = out.stat().st_size
        print(f"  saved {filename:24s} {size:>8,} bytes  (req: {json.dumps(body)})")


if __name__ == "__main__":
    print(f"Capturing raw HL info samples -> {SAMPLES_DIR}")
    capture()
    print("done.")
