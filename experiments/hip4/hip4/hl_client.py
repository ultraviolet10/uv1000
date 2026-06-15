"""Hyperliquid info-endpoint client. Read-only; one POST per request type.

Rate-limit hygiene (build doc rule 6): exponential backoff with jitter on 429/5xx,
max 5 retries, honoring Retry-After. After exhausting retries it raises HlError;
the poller catches that and skips the cycle rather than crashing the loop.
"""

from __future__ import annotations

import random
import time
from typing import Any

import requests

from .config import HL_INFO_URL

MAX_RETRIES = 5
BASE_BACKOFF_S = 1.0
MAX_BACKOFF_S = 30.0


class HlError(Exception):
    """Hyperliquid request failed after retries."""

    name = "HlError"


class HlClient:
    def __init__(self, *, sleep=time.sleep, session: requests.Session | None = None) -> None:
        # sleep is injected so tests can run backoff logic without real waiting.
        self._sleep = sleep
        self._session = session or requests.Session()

    def _post(self, body: dict[str, Any]) -> Any:
        last_err: Exception | None = None
        for attempt in range(MAX_RETRIES):
            try:
                resp = self._session.post(HL_INFO_URL, json=body, timeout=30)
            except requests.RequestException as err:  # network error -> retry
                last_err = err
                self._backoff(attempt, None)
                continue
            if resp.status_code == 429 or resp.status_code >= 500:
                last_err = HlError(f"HTTP {resp.status_code} for {body.get('type')}")
                self._backoff(attempt, resp.headers.get("Retry-After"))
                continue
            if resp.status_code >= 400:
                raise HlError(f"HTTP {resp.status_code} for {body.get('type')}: {resp.text[:200]}")
            return resp.json()
        raise HlError(f"exhausted {MAX_RETRIES} retries for {body.get('type')}") from last_err

    def _backoff(self, attempt: int, retry_after: str | None) -> None:
        if retry_after:
            try:
                self._sleep(float(retry_after))
                return
            except ValueError:
                pass
        delay = min(BASE_BACKOFF_S * (2**attempt), MAX_BACKOFF_S)
        self._sleep(delay + random.uniform(0, delay * 0.25))  # full-ish jitter

    # --- endpoints ---

    def all_mids(self) -> dict[str, str]:
        """coin -> mid price (string). Includes #N outcome coins."""
        return self._post({"type": "allMids"})

    def outcome_meta(self) -> dict[str, Any]:
        """{outcomes: [...], questions: [...]}. See meta.py for parsing."""
        return self._post({"type": "outcomeMeta"})

    def candles(self, coin: str, interval: str = "1d", start_time: int = 0) -> list[dict[str, Any]]:
        """OHLCV candles for one coin. Each: t,T,s,i,o,h,l,c, v (volume), n (trades).
        The volume source for #N coins (they are absent from metaAndAssetCtxs)."""
        req = {"coin": coin, "interval": interval, "startTime": start_time}
        return self._post({"type": "candleSnapshot", "req": req})
