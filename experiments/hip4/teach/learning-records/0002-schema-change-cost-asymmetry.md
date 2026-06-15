# Schema change-cost asymmetry: grain understood, silent-meaning-change not yet

L0002 (forward-compatible schema design). Learner scored 2/4: correct on Q2
(changing the grain = expensive) and Q4 (backfilling an existing nullable column =
cheap). Missed Q1 (adding a new nullable column = cheap — answered expensive) and
Q3 (redefining a live column's meaning in place = the most dangerous change —
answered cheap).

**Diagnosis (drives future sessions):**

- Q1 miss = mild over-caution: treats schema _additions_ as inherently risky. The
  nuance that a _nullable_ add is backward/forward-compatible (old rows NULL, old
  queries unaffected) is not yet automatic.
- Q3 miss = the important gap: the learner does not yet feel the danger of
  _silent_ semantic drift (a change that throws no error but corrupts the time
  series). This is a recurring senior blind spot worth reinforcing whenever a
  column's meaning is at stake.

**Implication:** when L0003 (idempotency) and later lessons touch column
semantics, explicitly call out "does this change MEANING silently?" as a check.
Reinforce nullable-add-is-free in passing. Solidifying: the learner reliably spots
_structural_ expense (grain) but not _semantic_ expense (meaning) — that's the next
edge to push.
