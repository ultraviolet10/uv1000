# Genuinely ambiguous design calls landed cleanly (L0007 4/4)

L0007 (query design & materialization — where the duplicated `(coin, day)` dedupe
CTE should live). Scored 4/4. This lesson was built deliberately as "it depends"
judgment, not recognition, and the learner handled the ambiguity well:

- **Q1 (drift):** named the real cost of duplication as *silent divergence* (one
  edited copy -> one panel 288x off, dashboard disagrees with itself), not
  ugliness/perf. Connected it back to the L0006 silent-bug family unprompted-feeling.
- **Q2 (when to materialize — conditional):** picked the three-part conjunction
  (recompute slow AND reused widely AND staleness acceptable) over the absolutist
  "always" / "never". This is the load-bearing judgment item.
- **Q3 (where it lives TODAY — ambiguous):** chose "keep recompute but single-source
  the CTE intent" over premature materialization. Correctly sized the design to the
  current consumer count + scan cost rather than over-building.
- **Q4 (silent-staleness retention beat):** identified that materializing signs you
  up for stale-between-refresh + a backfill — a new silent failure mode. Retention
  of the silent-failure instinct confirmed a third time.

**Why this matters:** L0006 confirmed the silent-failure instinct generalizes across
layers. L0007 confirms the learner can now hold *open* design questions (no single
right answer) and reason about tradeoffs by sizing to consumers/cost/freshness,
which is the planning+codebase-design altitude the MISSION targets. The over-caution
seen way back in L0002 Q1 (treating additions as inherently risky) did NOT recur —
they chose recompute-now over premature materialization, i.e. correctly declined to
over-build.

**Arc trend:** L0001 1/4 -> L0002 2/4 -> L0003 3/4 -> L0004 3/4 -> L0005 4/4 ->
L0006 4/4 -> L0007 4/4. Three consecutive 4/4 at the raised baseline.

**Implication for L0008:** no weak edge left to babysit; lean fully into judgment.
L0008 (presenting data honestly / falsifiable claims) should push the *framing*
skill — making a claim refutable, disclosure-as-feature — and can assume grain +
silent-failure + tradeoff-sizing are owned. Watch for whether the learner
proactively reaches for falsifiability and disclosure without being cued; that's the
signal they've internalized "honest presentation" as a default, not a checklist item.
