"""hip4_state.json: the poller's durable memory between cycles.

Holds active markets + last-seen mids (settled markets vanish from the API, so
this file IS the settlement price source) and, under idempotency Option B, the
snapshot high-water mark. It is correctness-critical, so writes are ATOMIC:
write a sibling temp file, fsync, then os.replace (atomic rename on the same
filesystem). A crash mid-write leaves the old file intact, never a half-written one.
"""

from __future__ import annotations

import contextlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

STATE_PATH = Path(__file__).resolve().parent.parent / "hip4_state.json"


def load_state(path: Path = STATE_PATH) -> dict[str, Any]:
    """Return the persisted state, or an empty dict on first run."""
    if not path.exists():
        return {}
    return json.loads(path.read_text())


def save_state(state: dict[str, Any], path: Path = STATE_PATH) -> None:
    """Atomically persist state. tmp + fsync + os.replace so the file is never
    observed half-written, even if the process dies mid-call."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=".hip4_state.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(state, f, indent=1)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_name, path)  # atomic on the same filesystem
    except BaseException:
        # never leave a stray temp file behind on failure
        with contextlib.suppress(OSError):
            os.unlink(tmp_name)
        raise
