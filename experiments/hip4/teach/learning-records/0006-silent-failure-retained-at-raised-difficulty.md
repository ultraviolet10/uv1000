# Silent-failure instinct holds at raised difficulty, now in the metric layer (L0006 4/4)

L0006 (honest metric modeling — the `day_ntl_vlm` daily-cumulative double-count).
Scored 4/4, and this was the first lesson run at the explicitly raised baseline
(genuinely ambiguous design calls, not guided recognition). All four landed:

- **Q1 the headline trap:** `SUM(day_ntl_vlm)` over snapshots = ~288x overcount, no
  error. Got it.
- **Q2 the fix:** MAX per `(coin, day)` then SUM (dedupe-to-grain before aggregate).
- **Q3 (ambiguous design call):** why `MAX` beats argmax-by-timestamp — the
  cumulative is monotonic so its max is its final value, and MAX skips the early
  all-NULL rows an argmax could land on. This was a real judgment item (pick the
  instrument robust to the data's edges), not recognition. Got it.
- **Q4 (silent-failure retention beat):** a not-yet-refreshed coin's all-NULL
  `day_ntl_vlm` -> MAX is NULL -> contributes 0 silently -> owe the reader a
  coverage disclosure. Got it.

**Why this matters:** the tracked weak spot since LR-0002 was silent/semantic
failure (corruption that throws no error). L0005 closed it on state files; L0006
re-hit the same enemy one layer up — in the *numbers* — at higher difficulty, and
the learner caught both the headline silent SUM and the subtle silent-NULL-0. The
instinct now generalizes across layers (schema -> state -> metrics), not just the
context it was first taught in.

**Arc trend:** L0001 1/4 -> L0002 2/4 -> L0003 3/4 -> L0004 3/4 -> L0005 4/4 ->
L0006 4/4 (at raised baseline). The altitude/triage habit and the silent-failure
instinct are both solid. Grain-of-a-metric and dedupe-before-aggregate are now
demonstrated, not just exposed.

**Implication for the rest of Stage 2:** keep the floor raised. L0007 (query design
& materialization) should be a genuine codebase-design-at-the-SQL-layer judgment
call (where the shared dedupe CTE lives so it isn't re-derived/re-broken across
three panels), not a definitions lesson. L0008 (presenting data honestly /
falsifiable claims) can lean fully into judgment — the disclosure-as-a-feature idea
already landed in L0006 Q4, so build on it rather than re-teach it. No remaining
open weak edge to babysit; watch instead for whether the learner *proactively*
names grain/disclosure without being prompted.
