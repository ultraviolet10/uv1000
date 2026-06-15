# HIP-4 -> Dune pipeline

Ingests Hyperliquid HIP-4 outcome-market data into custom Dune tables, powering a
public dashboard. First experiment in this monorepo. **Python island** (uv + ruff

- pytest), deliberately outside the repo's pnpm/oxlint toolchain (see the build
  plan). Spec of record: the HIP-4 build-agent doc + `hip4_e2e_flow_v2.md`.

## Setup

```sh
cd experiments/hip4
cp .env.example .env          # fill DUNE_KEY + DUNE_NAMESPACE (Dune username)
just install                  # uv sync
```

## Commands (from repo root: `just hip4 <verb>`, or here: `just <verb>`)

| verb                 | does                                              |
| -------------------- | ------------------------------------------------- |
| `install`            | `uv sync` deps into `.venv`                       |
| `test`               | `uv run pytest`                                   |
| `lint` / `fmt`       | ruff check / fix+format                           |
| `samples`            | capture fresh raw API responses into `samples/`   |
| `create-tables`      | Stage 0: create the five Dune tables (idempotent) |
| `poll` / `poll-once` | Stage 1: run the poller loop / one cycle          |

## Layout

```
create_tables.py     Stage 0: provision Dune tables
hip4/                package (small modules, no framework)
  config.py          env load + endpoints (eager-validated)
  hl_client.py       Hyperliquid info client (allMids, outcomeMeta, candles; backoff)
  dune_client.py     Dune table create/insert/clear (idempotent)
  coins.py           #N <-> (outcome_index, side_index); YES/NO; mid->prob
  meta.py            parse outcomeMeta -> hip4_markets rows + question linkage
  snapshots.py       build snapshot rows from allMids + hourly candle volume
  settlements.py     diff active set vs state -> last_mid_heuristic rows
  state.py           hip4_state.json atomic read/write
  poller.py          dual-cadence loop
samples/             committed raw API captures (verify-don't-assume evidence)
queries/             Dune SQL (Stage 2+)
logs/                stageN.md verification logs
tests/               pytest
teach/               /teach learning workspace (lessons, mission, glossary)
```

## Domain quick-reference

- `#N` coin: `N = 10*outcome_index + side_index`; even side = first (YES), odd = NO.
- YES mid + NO mid ~= 1.0; YES mid = implied probability.
- Settled markets vanish from the API -> `hip4_state.json` holds last-seen mids
  (the settlement price). It is sacred; written atomically.
- Verified API reality (Jun 2026), overriding the spec's stale domain facts:
  `outcomeMeta` description is **prose, not pipe-delimited**; `#N` coins are
  **absent** from `metaAndAssetCtxs`/`spotMetaAndAssetCtxs`; volume comes from
  **`candleSnapshot`** (`v`,`n`); `open_interest` has no known source (NULL).

```

```
