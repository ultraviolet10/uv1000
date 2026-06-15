-- Tier 2 -- growth: weekly notional + week-over-week growth rate. The dashboard
-- story is "growth RATE, not level" (HIP-4 is ~0.7% of prediction-market volume at
-- launch; the bet is the slope). WoW growth is that slope.
--
-- THE GRAIN TRAP (L0006): collapse hip4_snapshots to one row per (coin, day) via
-- MAX(day_ntl_vlm) BEFORE summing, or every total is ~288x too big. CTE intentionally
-- duplicated across the Tier queries (Dune can't share a CTE; see L0007).
--
-- NO PARAMS (v1): all coins, all dates. Category / date-range filtering deferred (the
-- param UX is a footgun and Tier 3 already gives the category split). For a DAILY area
-- chart instead of weekly bars: swap date_trunc('week', d) -> date_trunc('day', d) and
-- drop the LAG/WoW columns.

WITH per_coin_day AS (
    SELECT coin, date_trunc('day', time) AS d, MAX(day_ntl_vlm) AS notional
    FROM dune.uv1000.hip4_snapshots
    GROUP BY 1, 2
),
weekly AS (
    SELECT date_trunc('week', d) AS week, SUM(notional) AS notional
    FROM per_coin_day
    GROUP BY 1
)
SELECT
    week,
    notional,
    LAG(notional) OVER (ORDER BY week) AS prev_week_notional,
    CASE
        WHEN LAG(notional) OVER (ORDER BY week) > 0
        THEN (notional - LAG(notional) OVER (ORDER BY week))
             / LAG(notional) OVER (ORDER BY week)
    END AS wow_growth   -- fraction; format as % on the chart. NULL for the first week.
FROM weekly
ORDER BY week
