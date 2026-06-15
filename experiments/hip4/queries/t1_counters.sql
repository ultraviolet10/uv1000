-- Tier 1 -- headline counters: lifetime notional, today's notional, live markets,
-- settled count. Build one Dune query, drive FOUR Counter widgets off it (each
-- counter picks one column) -- reuse, not four near-identical queries (see L0007).
--
-- THE GRAIN TRAP (L0006): hip4_snapshots.day_ntl_vlm is a DAILY CUMULATIVE
-- (candle(1d).v * close), refreshed hourly and stamped onto EVERY 5-min snapshot of
-- that coin that day. ~288 rows per coin/day carry the same daily total, so a naive
-- SUM(day_ntl_vlm) overcounts ~288x with no error. We MUST collapse to one row per
-- (coin, day) with MAX (the cumulative is monotonic, so MAX = the day's final value,
-- and MAX skips the early all-NULL rows) BEFORE summing.
--
-- NO PARAMS: headline counters are GLOBAL KPIs (not category-filtered) -- category
-- slicing is Tier 3's job. No markets join needed here either. Volume is APPROXIMATE
-- (v*close single-price proxy) -- disclose on the dashboard.

WITH per_coin_day AS (
    SELECT coin, date_trunc('day', time) AS d, MAX(day_ntl_vlm) AS notional
    FROM dune.uv1000.hip4_snapshots
    GROUP BY 1, 2
)
SELECT
    -- lifetime notional across all coin-days (approx; v*close proxy)
    SUM(notional) AS lifetime_notional,
    -- today's notional (UTC): today's cumulative-so-far. NOTE: "today so far", not a
    -- rolling trailing-24h -- a daily-cumulative grain cannot express a clean window.
    SUM(CASE WHEN d = date_trunc('day', now()) THEN notional END) AS notional_today,
    -- live markets = distinct outcome coins in the most recent snapshot
    (SELECT COUNT(DISTINCT coin) FROM dune.uv1000.hip4_snapshots
       WHERE time = (SELECT MAX(time) FROM dune.uv1000.hip4_snapshots)) AS live_markets,
    -- settled markets to date (0 until the first market expires)
    (SELECT COUNT(*) FROM dune.uv1000.hip4_settlements) AS settled_count
FROM per_coin_day
