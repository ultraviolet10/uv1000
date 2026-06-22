# Risk-first scoping demonstrated live, unprompted (covers lesson L0010)

Handed Stage 3 with a three-option ingestion plan (self-ingest APIs / fork Dune
tables / seed CSV), the learner did not pick among them — they proactively asked
to research what Polymarket/Kalshi data already exists on Dune *first*. That move
refuted the plan's load-bearing assumption ("we must self-ingest these volumes")
and deleted an entire stage (`pk_ingest.py` + two external API contracts + a seed
CSV): Dune already curates `polymarket_polygon.*` and `kalshi.*`. This is the
exact skill L0001 caught the learner *lacking* (scored 1/4: trusted the spec); it
now appears at full strength, applied to scoping rather than a single parser, and
without being cued.

**Evidence:** unprompted question "should we research existing polymarket/kalshi
tables before building?" at the open scoping checkpoint — the verify-don't-assume
reflex (L0001) generalized one level up to plan-shaping. Also chose the more
rigorous options at both follow-up forks (live-query over premature materialization
per L0007; category-sliced over venue-total for fairness per L0009-in-progress; and
added the sports cut himself, reasoning from the live World Cup driving HIP-4's
current volume — a correct read of where the growth signal actually is).

**Implications:**
- L0001's original weak area is closed at altitude. Stop treating risk-first /
  spec-criticism as an open weakness; it is now demonstrated on a real plan.
- The plan-review posture (NOTES) is working better than quizzing. Continue handing
  the learner real decisions and reviewing their sequencing, rather than recognition
  quizzes. Watch for the same proactivity on Stage 4's open `open_interest`/fills
  source gap (the next load-bearing unknown).
- Remaining genuinely-untested area: cross-system reconciliation under conflicting
  grains/definitions (L0009) — partially exercised via the category/sports calls,
  but the apples-to-apples judgment (both-sides counting, fake precision) is not yet
  confirmed. Next record covers L0009 once the learner engages it.
