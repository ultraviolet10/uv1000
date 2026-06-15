# HIP-4 → Dune — Stage 2 Handoff (for a fresh agent)

> This is a HANDOFF. The previous session built Stage 0-1 (live) and taught 5
> lessons, then `/clear`ed. You have NO prior conversation context — everything you
> need is here. Read it fully before acting. Spec of record: the HIP-4 build-agent
> doc + `hip4_e2e_flow_v2.md` (staged 0→5). This experiment lives at
> `experiments/hip4/` in the `uv1000` monorepo.

## What this is

A data pipeline ingesting Hyperliquid HIP-4 outcome-market data into custom Dune
tables, powering a public dashboard. Two parallel tracks, by the user's design:

1. **Build** the pipeline (hybrid: design + key code inline with the user;
   delegate mechanical grunt-work).
2. **Teach** via the `/teach` skill — interleaved mini-lessons at genuine
   senior-judgment decision points. **The user's real goal is the strategic
   skills** (systems design, codebase design, planning/scoping), using this build
   as the gym. Teaching is not optional; it is the point. Continue it.

## STATUS: Stage 0-1 DONE and live

- **Stage 0** — 5 Dune tables created under namespace **`dune.uv1000.*`**
  (`hip4_markets`, `hip4_snapshots`, `hip4_settlements`, `hip4_fills_daily`,
  `pk_volumes`). Idempotent create verified. `logs/stage0.md`.
- **Stage 1** — poller built + tested + run live. `logs/stage1.md`. 18 tests pass,
  ruff clean.
- **Live data right now** (verified via Dune query): `hip4_snapshots` ~828 rows
  (3 timestamps × 276 coins), `hip4_markets` 276, others 0. **The user has started
  `just hip4 poll` in the background**, so snapshot rows are accumulating every
  5 min; markets stays ~276; settlements appear as markets expire.

## CRITICAL facts you must not relearn the hard way

- **Verified API reality (overrides the spec's stale domain facts):**
  `outcomeMeta` description is **prose, not pipe-delimited**; `#N` coins are
  **absent** from `metaAndAssetCtxs`/`spotMetaAndAssetCtxs`; per-coin volume comes
  from **`candleSnapshot`** (`v`,`n`); `open_interest` has **no source** (NULL).
  Raw evidence committed in `experiments/hip4/samples/`.
- **⚠️ THE STAGE-2 LANDMINE — `day_ntl_vlm` is a DAILY CUMULATIVE, not
  per-snapshot.** It is `candle(1d).v * close`, refreshed hourly and stamped onto
  every snapshot. So all ~288 snapshots of a coin in one day carry (growing copies
  of) the *same* daily total. **SUMMing `day_ntl_vlm` across snapshot rows
  multiplies volume by ~288 — a silent overcount.** Correct notional =
  **the latest (max) `day_ntl_vlm` per `(coin, day)`**, then sum those. Every Tier
  1/2 volume query must dedupe to one row per `(coin, day)` first. This is both the
  #1 correctness risk AND the centerpiece teaching beat (see below).
- **`day_ntl_vlm` is currently sparse** — only populates going forward, only for
  coins a candle-refresh fetched. Early rows (06:15/06:20) are all-NULL; coverage
  broadens now that the user runs the full loop (no `--candle-limit`).
- **Volume is APPROXIMATE** (`v * close`, single-price proxy) until the Stage-4
  fills pipeline. The dashboard must disclose this.
- **NULL columns** (enrichment deferred): `class`, `underlying`, `target_price`,
  `period`, `expiry`, `deploy_type`, `deployer`. Stage 2 populates **`class`**.
  `deploy_type`/`deployer` have **no API source** — the canonical-vs-builder split
  in Tier 3 cannot be computed; show "unknown" or omit, and say so.
- **Idempotency = Option B** (append-only + poller-side guard in
  `hip4_state.json`): snapshots dedupe on floored timestamp, markets on `coin`,
  settlements on `outcome_index`. Dune has **no UNIQUE/UPSERT/row-delete-by-
  predicate** — only `insert` (append) and `clear` (whole table). Consequence for
  Stage 2 enrichment below.
- **0 settlements so far** — Tier 1 "settled count" is 0 until markets expire.

## Repo / tooling facts

- **Python island** at `experiments/hip4/` (uv + ruff + pytest), deliberately
  outside pnpm/oxlint. Run via **`just hip4 <verb>`** from repo root (`install`,
  `test`, `lint`, `fmt`, `samples`, `create-tables`, `poll`, `poll-once`). Local
  `experiments/hip4/Justfile` + a root passthrough recipe.
- **Excluded from the JS toolchain**: `experiments/hip4/` is in root
  `.prettierignore` (oxfmt) and `.oxlintrc.json` `ignorePatterns` (oxlint). Do not
  run oxfmt/oxlint on it; it formats/lints itself via ruff (`just hip4 fmt`/`lint`).
- **`.env`** (gitignored) holds `DUNE_KEY` + `DUNE_NAMESPACE=uv1000`.
- **`hip4/schemas.py` is the single source of truth** for table schemas AND CSV
  column order (shared by `create_tables.py` and the poller). Add columns here, nowhere else.
- Key modules: `config.py`, `coins.py` (#N math), `hl_client.py` (backoff),
  `dune_client.py` (create/insert/clear), `meta.py` (outcomeMeta parse +
  `market_row_to_dict`), `snapshots.py`, `settlements.py`, `state.py` (atomic),
  `poller.py` (injected deps: hl/dune/now). `util.py` (CSV/timestamp helpers).
- **Dune query API** (you'll need it for Stage 2 — it's not yet in `dune_client`):
  create `POST /api/v1/query {name,query_sql,is_private}` → `query_id`; execute
  `POST /api/v1/query/{id}/execute {performance:"medium"}` → `execution_id`; poll
  `GET /api/v1/execution/{id}/status` until `QUERY_STATE_COMPLETED`; fetch
  `GET /api/v1/execution/{id}/results`. Header `X-Dune-Api-Key`. Consider adding a
  `run_query()`/`create_saved_query()` method to `dune_client.py` (reuse, L0004).
- **Not committed**: the user is pushing Stage 0-1 themselves. Do not commit
  without explicit ask (standing rule). A throwaway saved Dune query named
  "hip4 diag" exists in the account — safe to delete.

## Stage 2 — the work (in order)

Decisions already made with the user: **enrich `class` first**, then Tier 3;
**continue teaching at raised difficulty**; **you write SQL + create saved Dune
queries, the user assembles the dashboard in the UI from your guide.**

### A. Metadata enrichment (prereq for Tier 3 composition)
- New pure module e.g. `hip4/classify.py`: `classify(title, question_name,
  description) -> class` via keyword rules (crypto | macro | sports | …) +
  a committed `overrides.csv` for hand-corrections. Pure → unit-test it (L0004 seam).
- Wire into the poller's hourly metadata sync so new market rows carry `class`.
- **Backfilling existing rows:** Dune has **no UPDATE**. `hip4_markets` is small
  (~276) and fully re-derivable, so the clean move is **clear + reinsert** the
  whole dimension on the metadata sync (Option A — exactly the case L0003 said it
  fits). This changes the markets write strategy from append-new to full-refresh;
  **run it as a teach-then-decide checkpoint** (append+guard vs clear+reinsert for
  a small re-derivable dimension).
- Test: classifier on the committed `samples/outcomeMeta.json` (real titles).

### B. Query layer — `experiments/hip4/queries/*.sql`
One concept per file, parameterized with `{{date_range}}` and `{{category}}`.
**Every volume query must first collapse `hip4_snapshots` to one row per
`(coin, day)` (latest `day_ntl_vlm`) before summing** (see landmine above).
- `t1_counters.sql` — lifetime + 24h notional, live markets, settled count.
- `t2_growth.sql` — daily/weekly notional + WoW growth.
- `t3_composition.sql` — stacked notional by `class`; market count by `class`;
  canonical-vs-builder split (deploy_type NULL → mark "unknown"/omit + disclose).

### C. Dashboard
- Create the queries as **saved Dune queries via API**; capture their URLs/IDs.
- Write the user a **dashboard-assembly guide**: KPI counter row (Tier 1) →
  growth (Tier 2) → composition (Tier 3), plus the two **text widgets** from the
  spec: (1) the 0.7%-launch-share framing (why growth-rate, not level); (2) the
  falsifiable claim "if HIP-4 stays >80% crypto binaries it's an options product,
  not a Polymarket competitor." Plus a methodology/disclosure widget (self-ingested
  via HL API; volume is candle-approximate; Kalshi/fills not yet present).
- User assembles + publishes in the Dune UI; record the public URL.

**Exit criteria:** public dashboard URL with Tiers 1-3 rendering from real data;
volume-approximation + class-enrichment disclosed; verification log `logs/stage2.md`.

## Teaching plan — Stage 2 (continue /teach, raised difficulty)

Workspace: `experiments/hip4/teach/` (committed). Read `MISSION.md`, `NOTES.md`,
`GLOSSARY.md`, and `learning-records/*` FIRST — they encode how to teach this user
and where they are. Lessons are self-contained beautiful HTML in `lessons/NNNN-*.html`
with an interactive quiz + immediate feedback; open with `open <file>`; write a
`learning-record` only when the user demonstrates (or misses) understanding.

**Where the learner is (from learning-records):** score trend 1→2→3→3→4 across
L0001-5; the *silent/semantic-failure* edge (corruption that throws no error) was
their weak spot and is now CLOSING (L0005 4/4). New smaller edge: **non-obvious
seams** (clock/randomness/env), missed in L0004. Per LR-0005, the baseline is
raised: give genuinely ambiguous design calls, not guided recognition. Keep one
silent-failure / non-obvious-seam beat per lesson to confirm retention. No emdashes
(repo protocol); be concise.

**Proposed Stage-2 lessons (interleave at the real decisions):**
- **L0006 — Honest metric modeling.** The `day_ntl_vlm` double-count trap: a SUM
  that throws no error but is 288× wrong. Lands exactly on the learner's tracked
  edge (silent semantic error). Teach: grain of a metric, dedupe-before-aggregate,
  disclosing approximation. **Centerpiece — do this one well.**
- **L0007 — Query design & materialization.** Parameterized queries, where to
  compute, when to materialize an intermediate vs recompute; reuse one query across
  panels. (Codebase-design at the SQL layer.)
- **L0008 — Presenting data honestly / falsifiable claims.** The >80%-crypto claim
  as a scientific, refutable framing; disclosures as a feature not an apology.
- Teach-then-decide checkpoints: markets full-refresh vs append (enrichment);
  classifier taxonomy + overrides workflow.

## Open decisions for the next agent (run teach-then-decide)
- `hip4_markets` write strategy once enrichment mutates rows: clear+reinsert
  (small, re-derivable) vs append+guard. (Recommend clear+reinsert.)
- Classifier taxonomy (which `class` values) + how overrides.csv is maintained.
- `deploy_type`/`deployer`: no source — show "unknown" or omit from Tier 3.

## How to run / verify
- `just hip4 test` (pytest, expect 18+ green) · `just hip4 lint`.
- The poll loop is running in the background (user-started); confirm fresh
  snapshot timestamps appear in `dune.uv1000.hip4_snapshots`.
- Use the Dune query API pattern above to run/verify Stage-2 SQL against live data.
- Re-capture samples if API shapes are in doubt: `just hip4 samples`.

## Pointers
- Build plan history + verified-reality detail: `experiments/hip4/logs/stage{0,1}.md`.
- Lessons + learner model: `experiments/hip4/teach/`.
- Later stages (3 comparative / 4 fills / 5 signature insights) remain per the spec;
  out of scope until Stage 2 ships.
