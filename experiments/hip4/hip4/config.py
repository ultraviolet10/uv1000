"""Config + endpoints. Eager-validate env so we crash early on bad config, not
mid-run. Stdlib only (no python-dotenv) per the build doc's 'requests + stdlib'."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

HL_INFO_URL = "https://api.hyperliquid.xyz/info"
DUNE_API_BASE = "https://api.dune.com/api/v1"

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"


def _load_env_file(path: Path) -> None:
    """Minimal .env loader. Existing env vars win (setdefault), so a real shell
    export or CI secret overrides the file."""
    if not path.exists():
        return
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, val = line.partition("=")
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class Config:
    dune_key: str
    dune_namespace: str


def load_config() -> Config:
    """Load + validate required secrets. Raises SystemExit with a clear message
    if anything is missing, rather than failing deep inside an API call."""
    _load_env_file(_ENV_PATH)
    key = os.environ.get("DUNE_KEY", "").strip()
    namespace = os.environ.get("DUNE_NAMESPACE", "").strip()
    missing = [name for name, val in (("DUNE_KEY", key), ("DUNE_NAMESPACE", namespace)) if not val]
    if missing:
        raise SystemExit(
            f"Missing required env: {', '.join(missing)}. "
            "Copy experiments/hip4/.env.example to .env and fill in real values."
        )
    return Config(dune_key=key, dune_namespace=namespace)
