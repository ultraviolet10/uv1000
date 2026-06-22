# HIP-4 -> Dune dashboard: assembly guide

You assemble + publish in the Dune UI; this guide is the recipe. SQL lives in
`queries/*.sql`. Spec: `STAGE2_HANDOFF.md` (Tiers 1-3). Honest-metric rules: L0006.

## 0. Prerequisite (do this first)

The poller must have run the **new** Stage-2 code at least once on the hourly path,
so `hip4_markets.class` (+ underlying/expiry/target/period) is populated. The
background loop you started runs the OLD code. Restart it, or stop it and run once:

```
just hip4 poll-once --hourly      # clears + reinserts hip4_markets with class
```

Until then `class` is NULL and Tier 3 shows everything as `other` (the query
`COALESCE`s NULL -> 'other'). Verify with:
`SELECT class, count(*) FROM dune.uv1000.hip4_markets GROUP BY 1`
(expect roughly sports 258, crypto 8, macro 2, other 8 at current live data).

## 1. Create the three saved queries

New query per file; paste the SQL; name them `hip4 t1 counters`, `hip4 t2 growth`,
`hip4 t3 composition`. Add parameters:

**v1 has NO parameters.** t1, t2, t3 are all param-free (all coins, all dates).
Category slicing lives in Tier 3's composition panel; date-range + category filters
are deferred to a later iteration. (Why: Dune's parameter widget repeatedly resolved
the `category` param to a non-`all` value, which made the volume CTEs filter to empty
and silently blanked `lifetime_notional`/`notional_today` while the unfiltered
counters still populated. Removing the param removed the footgun. If you re-add it
later, use `'{{category}}' IN ('all','') OR m.class = '{{category}}'` and confirm the
List value is actually `all`.)

Run each. Confirm the numbers look sane (t1 `lifetime_notional` ~= **$1.42M**, NOT a
~288x-inflated figure; if it is, the dedupe CTE got mangled, see L0006).

## 2. Visualizations per query

- **t1 counters** -> add **four Counter widgets** off this one query (reuse, L0007),
  each picking a column: `lifetime_notional`, `notional_today`, `live_markets`,
  `settled_count`. Format the two notionals as USD. `settled_count` is 0 until a
  market expires (expected).
- **t2 growth** -> **Bar chart**: x=`week`, y=`notional`. Add a **line** for
  `wow_growth` on a secondary axis, formatted as %. (For a daily area chart instead,
  see the swap note in `t2_growth.sql`.)
- **t3 composition** -> **Bar or pie**: dimension=`class`, value=`notional`. Add a
  small **table**: `class`, `markets`, `notional_share` (format share as %). This is
  the panel that makes the >80%-crypto claim checkable.

### t4 cross-venue (Stage 3)

New saved query from `queries/t4_cross_venue.sql`, named `hip4 t4 cross-venue`.

**Before trusting it:** the Polymarket/Kalshi table + column names in the SQL are
doc-derived candidates, NOT verified against the live schema. Open each venue CTE
alone first (`SELECT * FROM poly_by_cat`, etc.) and confirm it returns rows; if a
leg is empty, fix the table/column name (a vanished leg is the only symptom -- it
fails silently, L0006 family). Tune the Polymarket keyword lists + the Kalshi
category mapping to the real category values. Record the confirmed names in
`logs/stage3.md`.

Columns: `week, venue, scope, notional_usd, venue_share`. `scope IN ('total',
'crypto', 'sports')`. Sanity check: within each `(week, scope)`, `venue_share`
sums to ~1.0; and HIP-4 `scope='total'` weekly `notional_usd` must match t2's
weekly numbers (same dedupe -> same totals).

t4 reads the curated venue tables **live** (Dune maintains `polymarket_polygon.*`
+ `kalshi.*`), so no ingestion runs for Stage 3. The `pk_volumes` table is
**reserved, intentionally empty**: populate it only if live per-trade Polymarket
scans get credit-expensive, by materializing weekly `(week, venue, category)`
aggregates there and joining instead (L0007 materialize-when -- not justified yet
at one consumer).

-> Three **100%-stacked bar** charts off this one query (reuse, L0007), each with
a query-level filter on `scope`: x=`week`, y=`venue_share` (format %), stacked by
`venue`:
- **scope=total** -- overall venue share (the "~0.7%" framing, now sourced).
- **scope=crypto** -- the like-for-like cut that tests the options-product claim.
- **scope=sports** -- HIP-4's current World-Cup-driven growth vs incumbents.

## 3. Assemble the dashboard (panel order)

1. **Tier 1 KPI row** -- the four counters across the top.
2. **Tier 2 growth** -- weekly notional bars + WoW line beneath.
3. **Tier 3 composition** -- class bar/pie + share table.
4. **Tier 4 cross-venue** -- the three share bars (total, crypto, sports).

## 4. Three text widgets (the narrative the spec requires)

1. **Why growth-rate, not level.** "HIP-4 is ~0.7% of prediction-market volume at
   launch. The interesting question is the *slope*, not today's level. The Tier 2 WoW
   panel is the metric that matters; a small-but-accelerating venue is the bet."
2. **The falsifiable claim.** "Hypothesis: *if HIP-4 stays >80% crypto binaries by
   notional, it is an options product, not a Polymarket competitor.* The Tier 3
   `notional_share` panel refutes or supports this directly. (At current data the mix
   is sports-heavy -- the claim is about HL's trajectory, and is meant to be proven
   wrong by the data, not asserted.)"
3. **Methodology & disclosure** (honesty is a feature, L0006/L0008):
   - Data is **self-ingested** from the Hyperliquid info API (allMids / outcomeMeta /
     candleSnapshot), every 5 min + hourly metadata.
   - **Volume is approximate**: `day_ntl_vlm = candle(1d).v x close`, a single-price
     proxy, not summed fills. Per **outcome-coin** (both YES and NO sides counted).
   - Notional is computed at the **(coin, day)** grain (latest daily total per coin,
     then summed) to avoid the daily-cumulative double-count.
   - **"Today" = today-so-far (UTC)**, not a rolling trailing-24h (a daily-cumulative
     grain can't express a clean rolling window).
   - **Coverage is sparse**: a coin whose candle hasn't refreshed reads as 0 notional
     until its first refresh.
   - `class` is **keyword + structured-description derived** (`hip4/classify.py`);
     `other` is an honest unclassified bucket.
   - **No canonical-vs-builder split**: `deploy_type`/`deployer` are not served by the
     HL API, so that panel is deliberately omitted rather than shown empty.
   - **Cross-venue volume is not apples-to-apples** (Tier 4). The three venues define
     "volume" differently: HIP-4 = candle `v x close` approximation, **both YES+NO
     sides counted**, USDH treated 1:1 USD; Polymarket = USDC **actually matched**
     (single-sided), from Dune's curated `polymarket_polygon.market_trades`; Kalshi =
     contracts x price **daily reported** notional, from Dune's curated `kalshi.*`.
     The Tier 4 chart shows **order-of-magnitude share over time, not a precise
     ratio**. Polymarket/Kalshi categories for the crypto/sports cuts are
     **keyword-derived** (Polymarket ships no category column).
   - **Not yet present**: authoritative fills-based volume (Stage 4).

## 5. Publish

Publish the dashboard, copy the public URL, and paste it into `logs/stage2.md`
(verification log) so the stage has a checkable exit artifact.
