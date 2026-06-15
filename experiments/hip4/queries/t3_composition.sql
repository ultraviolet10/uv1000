-- Tier 3 -- composition: notional + market count by class. Feeds the falsifiable
-- claim "if HIP-4 stays >80% crypto binaries, it's an options product, not a
-- Polymarket competitor." A stacked bar / pie by class makes that claim checkable.
--
-- THE GRAIN TRAP (L0006): collapse to one row per (coin, day) via MAX(day_ntl_vlm)
-- BEFORE summing. CTE intentionally duplicated across the three Tier queries (see
-- the note in t2_growth.sql + L0007).
--
-- DELIBERATELY OMITTED: the canonical-vs-builder (deploy_type) split. deploy_type /
-- deployer have NO source in the HL API (always NULL), so a provenance panel would
-- be empty/misleading. We omit it and disclose the gap in the methodology widget
-- rather than render a hollow panel.
--
-- 'class' taxonomy: crypto | macro | sports | other (keyword + structured-desc
-- derived; see hip4/classify.py). 'other' is shown, not hidden -- an honest
-- unclassified bucket. Lifetime grain (no date param); add one like t2 if needed.

WITH per_coin_day AS (
    SELECT
        coin,
        date_trunc('day', time) AS d,
        MAX(day_ntl_vlm)        AS notional
    FROM dune.uv1000.hip4_snapshots
    GROUP BY 1, 2
),
notional_by_coin AS (
    SELECT coin, SUM(notional) AS notional   -- lifetime notional per coin
    FROM per_coin_day
    GROUP BY 1
)
SELECT
    COALESCE(m.class, 'other')        AS class,
    COUNT(DISTINCT m.outcome_index)   AS markets,        -- markets (outcomes), not coins
    COALESCE(SUM(n.notional), 0)      AS notional,
    -- share of total notional -- the number the >80% claim is checked against
    COALESCE(SUM(n.notional), 0)
        / NULLIF(SUM(SUM(n.notional)) OVER (), 0)        AS notional_share
FROM dune.uv1000.hip4_markets m
LEFT JOIN notional_by_coin n ON n.coin = m.coin
GROUP BY 1
ORDER BY notional DESC
