-- Tier 4 -- cross-venue share: weekly notional for HIP-4 vs Polymarket vs Kalshi,
-- as each venue's SHARE of the week's total. Turns the dashboard's prose "~0.7% of
-- prediction-market volume" into a sourced, falsifiable chart.
--
-- THREE SCOPES (one set of bars each): 'total' (all categories), 'crypto' (tests the
-- "HIP-4 is an options product" thesis), 'sports' (HIP-4 is ~258/276 sports markets
-- now, World-Cup-driven -- this is where its growth-vs-incumbents is actually visible).
--
-- ==========================================================================
-- CONFIRM THESE NAMES IN THE DUNE UI BEFORE TRUSTING RESULTS. They are derived
-- from Dune's prediction-markets docs, NOT verified against the live schema (the
-- query editor is the source of truth). Likely-to-need-adjustment:
--   Polymarket: polymarket_polygon.market_trades(amount, block_time, question)
--   Kalshi:     kalshi.market_report(daily_volume, category, <date col: date?>)
-- If a name is wrong the leg silently returns 0 rows (a leg vanishing from the
-- chart is the tell). Run each venue CTE alone first to confirm it returns rows.
-- ==========================================================================
--
-- COMPARABILITY CAVEAT (disclosed on the dashboard, not papered over): the three
-- "volumes" are NOT the same metric. HIP-4 = candle v*close approximation, BOTH
-- YES+NO sides counted, USDH treated 1:1 USD. Polymarket = USDC actually matched
-- (single-sided). Kalshi = contracts x price daily reported notional. This chart
-- shows order-of-magnitude SHARE over time, not a precise ratio.
--
-- THE GRAIN TRAP (L0006) still applies to the HIP-4 leg: collapse hip4_snapshots to
-- one row per (coin, day) via MAX(day_ntl_vlm) BEFORE summing, else ~288x overcount.
-- The 'total' HIP-4 numbers here must match t2_growth.sql's weekly notional.
--
-- Polymarket/Kalshi categories are KEYWORD-DERIVED (Polymarket ships no category
-- column; Kalshi's tag is mapped to our taxonomy). Tune the keyword lists in the UI.
-- Launch-aligned: all venues bounded to >= HIP-4 launch (2026-05-02).

WITH
-- ---- HIP-4: dedupe to (coin, day) grain, then tag by our enrichment class --------
hip4_per_coin_day AS (
    SELECT coin, date_trunc('day', time) AS d, MAX(day_ntl_vlm) AS notional
    FROM dune.uv1000.hip4_snapshots
    GROUP BY 1, 2
),
hip4_by_cat AS (
    SELECT
        date_trunc('week', pcd.d) AS week,
        'HIP-4' AS venue,
        CASE WHEN m.class IN ('crypto', 'sports') THEN m.class ELSE 'other' END AS cat,
        SUM(pcd.notional) AS notional
    FROM hip4_per_coin_day pcd
    LEFT JOIN dune.uv1000.hip4_markets m ON m.coin = pcd.coin
    GROUP BY 1, 2, 3
),
-- ---- Polymarket: native USD matched; category keyword-derived from `question` -----
poly_by_cat AS (
    SELECT
        date_trunc('week', block_time) AS week,
        'Polymarket' AS venue,
        CASE
            WHEN regexp_like(lower(question), 'btc|eth|bitcoin|ethereum|solana|crypto|price of') THEN 'crypto'
            WHEN regexp_like(lower(question), 'world cup|fifa|soccer|football|nba|nfl|premier league|champions league') THEN 'sports'
            ELSE 'other'
        END AS cat,
        SUM(amount) AS notional
    FROM polymarket_polygon.market_trades
    WHERE block_time >= DATE '2026-05-02'
    GROUP BY 1, 2, 3
),
-- ---- Kalshi: daily reported notional; map its category/tag to our taxonomy --------
kalshi_by_cat AS (
    SELECT
        date_trunc('week', date) AS week,
        'Kalshi' AS venue,
        CASE
            WHEN lower(category) = 'sports' THEN 'sports'
            WHEN lower(category) = 'crypto' THEN 'crypto'
            ELSE 'other'
        END AS cat,
        SUM(daily_volume) AS notional
    FROM kalshi.market_report
    WHERE date >= DATE '2026-05-02'
    GROUP BY 1, 2, 3
),
-- ---- combine, then expand into the three scopes --------------------------------
all_by_cat AS (
    SELECT * FROM hip4_by_cat
    UNION ALL SELECT * FROM poly_by_cat
    UNION ALL SELECT * FROM kalshi_by_cat
),
scoped AS (
    -- total = every category
    SELECT week, venue, 'total' AS scope, SUM(notional) AS notional_usd
    FROM all_by_cat
    GROUP BY 1, 2
    UNION ALL
    -- crypto + sports = the like-for-like cuts
    SELECT week, venue, cat AS scope, SUM(notional) AS notional_usd
    FROM all_by_cat
    WHERE cat IN ('crypto', 'sports')
    GROUP BY 1, 2, 3
)
SELECT
    week,
    venue,
    scope,
    notional_usd,
    notional_usd
        / NULLIF(SUM(notional_usd) OVER (PARTITION BY week, scope), 0) AS venue_share
FROM scoped
WHERE notional_usd > 0
ORDER BY scope, week, venue
