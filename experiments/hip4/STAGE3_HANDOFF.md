# HIP-4 → Dune — Stage 3 Handoff (for a fresh agent)

> This is a HANDOFF. Previous sessions built Stage 0-2 (live) and taught 8 lessons,
> then `/clear`ed. You have NO prior conversation context, everything you need is
> here. Read it fully before acting. This experiment lives at `experiments/hip4/` in
> the `uv1000` monorepo.

## What this is

A pipeline ingesting Hyperliquid HIP-4 outcome-market data into custom Dune tables,
powering a public dashboard. Two parallel tracks, by the user's design:

1. **Build** the pipeline (hybrid: design + key code inline with the user; delegate
   mechanical grunt-work).
2. **Teach** via the `/teach` skill, interleaved mini-lessons at genuine
   senior-judgment decision points. **The user's real goal is the strategic skills**
   (systems design, codebase design, planning/scoping), using this build as the gym.
   Teaching is not optional, it is the point. Continue it.

## STATUS: Stage 0-2 DONE and live

- **Stage 0** — 5 Dune tables under `dune.uv1000.*` (`hip4_markets`, `hip4_snapshots`,
  `hip4_settlements`, `hip4_fills_daily`, `pk_volumes`). `logs/stage0.md`.
- **Stage 1** — poller built/tested/live (snapshots every 5 min, hourly metadata +
  candle-volume refresh). `logs/stage1.md`.
- **Stage 2** — market `class` enrichment + Tier 1-3 SQL + **public dashboard**:
  https://dune.com/uv1000/hip-4-outcome-markets-visualizer . `logs/stage2.md`.
- The poller may be running in the background (user-started). It shares
  `hip4_state.json`; do NOT run `just hip4 poll*` concurrently with it (state-file
  race, and the running process may be on older code). Coordinate with the user.

## CRITICAL facts you must not relearn the hard way

- **`day_ntl_vlm` grain trap (lesson L0006).** It is a DAILY CUMULATIVE
  (`candle(1d).v * close`) stamped onto every 5-min snapshot, so `SUM(day_ntl_vlm)`
  across snapshot rows overcounts ~288x with no error. Always collapse to one row per
  `(coin, day)` via `MAX(day_ntl_vlm)` before summing. Verified live: deduped lifetime
  notional ~= $1.42M (the naive SUM would be hundreds of millions).
- **Volume lags one cycle.** The hourly candle refresh writes the volume cache AFTER
  the snapshot for that cycle is built, so volume lands on the NEXT snapshot. A fresh
  table reads NULL volume until a second cycle runs.
- **Structured descriptions exist (overrides the stale "prose only" note).** Crypto
  `priceBinary` markets carry pipe-delimited descriptions:
  `class:priceBinary|underlying:BTC|expiry:20260616-0600|targetPrice:65834|period:1d`.
  `hip4/classify.py` parses these (authoritative); prose markets fall back to keyword
  rules; `overrides.csv` wins over both. Taxonomy: crypto | macro | sports | other.
- **Markets dimension is full-refreshed** (clear + reinsert) every hourly sync, with
  `class` + structured fields; `first_seen` is preserved per coin in state (a naive
  reinsert would silently reset it).
- **No programmatic Dune access (this project's standing choice).** You write `.sql`
  files + an assembly guide (`DASHBOARD.md`); the user creates saved queries and
  assembles dashboards in the Dune UI. Do NOT add query-execution methods to
  `dune_client.py`.
- **Dune saved-query param footgun.** A parameter that resolves to a non-`all` value
  silently empties filtered CTEs (it blanked the volume counters twice in Stage 2).
  Stage 2 shipped param-free. If you add params, guard with
  `'{{p}}' IN ('all','') OR col = '{{p}}'` and confirm the value is actually set.
- **Dune table API is `insert` (append) + `clear` (whole table) only** — no
  UPDATE/UPSERT/row-delete. Small re-derivable dimensions => clear+reinsert;
  append+state-guard otherwise.
- `deploy_type`/`deployer` have no HL API source; the canonical-vs-builder split is
  omitted from Tier 3 + disclosed.

## Repo / tooling facts

- **Python island** at `experiments/hip4/` (uv + ruff + pytest), outside pnpm/oxlint.
  Run via **`just hip4 <verb>`** from repo root (`install`, `test`, `lint`, `fmt`,
  `samples`, `create-tables`, `poll`, `poll-once`; `poll`/`poll-once` forward flags,
  e.g. `just hip4 poll-once --hourly`).
- **`.env`** (gitignored) holds `DUNE_KEY` + `DUNE_NAMESPACE=uv1000`.
- **`hip4/schemas.py` is the single source of truth** for table schemas AND CSV column
  order. Add columns there, nowhere else.
- Key modules: `config.py`, `coins.py`, `hl_client.py` (backoff), `dune_client.py`
  (create/insert/clear), `meta.py` (outcomeMeta parse + `description` passthrough),
  `classify.py` (3-tier enrichment), `snapshots.py`, `settlements.py`, `state.py`
  (atomic), `poller.py` (injected deps; dual cadence), `util.py` (CSV/ts).
- **30 tests green, ruff clean.** Standing rule: **do not commit without explicit ask.**

## Stage 3 — the work (comparative)

Goal: put HIP-4 in context against incumbent prediction markets (Kalshi, Polymarket)
so the dashboard's "~0.7% of prediction-market volume" framing becomes a real, sourced
chart instead of prose. The target table exists and is EMPTY:
`pk_volumes (week, venue, category, notional_usd, contracts, source)` — grain
`(week, venue, category)`, weekly reference aggregates, NOT per-market.

**A. Decide the data source (OPEN — run as the opening teach-then-decide).** Options:
- Self-ingest from public APIs (Kalshi trade-api volume; Polymarket API / on-chain) via
  a small `pk_ingest.py` reusing `dune_client.insert_csv`.
- Fork existing Dune Polymarket community tables for Polymarket; ingest only Kalshi.
- Seed a committed CSV of weekly venue volumes from public reports; ingest once, refresh
  periodically. Simplest, least live, honest with disclosure.
Recommend: seed-CSV/periodic path for a shippable v1, upgrade to API ingestion if the
user wants it live. `pk_volumes` is small + re-derivable => clear+reinsert.

**B. The hard part (centerpiece teaching beat): apples-to-apples.** The three venues
define "volume" differently — HIP-4 is candle-approximate `v*close` per outcome-coin
(both sides counted); Polymarket is USDC matched; Kalshi is contracts x price.
Reconcile to one comparable `notional_usd` per `(week, venue, category)`, OR explicitly
disclose the mismatch. This is cross-system grain reconciliation (verify + grain +
honest-presentation combined).

**C. Query + panel.** `queries/t4_cross_venue.sql` (or similar): join HIP-4 weekly
notional (reuse the t2 `(coin,day)` MAX-collapse dedupe pattern) with `pk_volumes`,
producing venue share over time. Add to the dashboard via the `DASHBOARD.md` pattern
(user assembles in the UI). Refresh the methodology widget: the comparison is now
present, with its comparability caveat.

**Exit criteria:** cross-venue panel rendering from real `pk_volumes` data; the
volume-comparability caveat disclosed; `logs/stage3.md` verification log; dashboard
updated.

## Teaching plan — Stage 3 (continue /teach)

Read `teach/MISSION.md`, `NOTES.md`, `GLOSSARY.md`, and `learning-records/*` FIRST.

**Where the learner is:** L0001-8 scored 1→2→3→3→4→4→4→4. FOUR consecutive 4/4 at the
raised baseline. The silent/semantic-failure instinct is OWNED (confirmed across
schema, state, metric, CTE-drift, framing) — stop running retention beats for it, and
stop pre-defining vocabulary (lexical gaps closed). Per LR-0008/NOTES, the two areas
NOT yet stress-tested at this altitude:
1. **Risk-first sequencing / scoping under open ambiguity** (L0001's original weak
   area, never re-stressed) — give an open "what do you build first and why"
   decomposition, not a recognition quiz.
2. **Cross-system tradeoffs / grain reconciliation** — Stage 3 supplies this naturally
   (three venues, three volume definitions).
Consider shifting from quizzing toward **reviewing the learner's OWN plans**; watch
whether they proactively name grain / disclosure / falsifiability / risk-ordering
unprompted (the signal they've internalized it).

Lessons: continue `lessons/NNNN-*.html` (self-contained, interactive quiz + immediate
feedback, open with `open <file>`); write a `learning-record` only after demonstrated
or missed understanding. Proposed:
- **L0009** — apples-to-apples / comparable metrics: define a fair cross-venue
  comparison, or disclose why none exists. Lands on Stage 3 part B.
- **L0010** — risk-first scoping of an ambiguous external-data ingestion (data source,
  cadence, failure modes). Lands on Stage 3 part A.

## Open decisions for the next agent (teach-then-decide)

- Kalshi/Polymarket data source + cadence (API self-ingest vs fork-Dune vs seed CSV).
- How to define a comparable cross-venue "volume" (or disclose non-comparability).
- `pk_volumes` write strategy (recommend clear+reinsert; small, re-derivable).

## How to run / verify

- `just hip4 test` (expect 30+ green) · `just hip4 lint`.
- Confirm the live dashboard still renders; check `pk_volumes` row counts in Dune.
- Spec-of-record: this file + `logs/stage{0,1,2}.md` + `DASHBOARD.md`.

## Pointers

- Build history + verified reality: `logs/stage{0,1,2}.md`. Dashboard guide: `DASHBOARD.md`.
- Lessons + learner model: `teach/`. Later stages: Stage 4 fills (`hip4_fills_daily`,
  authoritative volume to retire the candle-approximation), Stage 5 signature insights.
