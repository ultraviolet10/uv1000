# Teaching notes (preferences + working state)

## How this learner wants to be taught

- **Interleaved, not front-loaded.** Lessons land at genuine decision points in
  the build, not in a separate "course". Cadence chosen: checkpoints.
- **Show the real artifact first, then make me do the judgment.** Ground every
  lesson in a concrete decision from _this_ build.
- **Strategic over tactical.** Skip syntax drills. Aim at the senior judgment
  call hiding inside each step.
- **Be concise** (repo CLAUDE.md protocol: no emdashes, dense, fragments OK).

## Lesson roadmap (interleaved with Stage 0-1 build)

- [x] L0001 — Reading a spec critically / verify-don't-assume _(planning)_ — scored 1/4
- [x] L0002 — Forward-compatible schema design _(systems + codebase)_ — scored 2/4
- [x] L0003 — Idempotency & at-least-once delivery _(teach-then-decide -> chose B)_ — scored 3/4
- [x] L0004 — Module boundaries & dependency injection _(codebase)_ — scored 3/4 (missed: clock as a seam)
- [x] L0005 — State as source of truth + graceful degradation _(systems)_ — scored 4/4

Arc complete (Stage 0-1). Trend: 1 -> 2 -> 3 -> 3 -> 4. The triage/altitude habit
is solidifying. The SILENT/SEMANTIC-failure edge (tracked since L0002 Q3) is now
CLOSING — L0005 hit it directly and scored 4/4. New smaller edge: the non-obvious
seams (clock/randomness/env), missed in L0004 Q1. Stage 2: raise difficulty toward
genuinely ambiguous design calls; keep one silent-failure / non-obvious-seam beat
per lesson to confirm retention.

## Open teaching threads

- L0003 is a real decision we deferred on purpose: pick idempotency strategy
  _after_ the lesson (delete/clear vs poller-side dedupe), informed by Dune's
  clear-only table API. Keep it genuinely open until then.

## Conventions

- Lessons: `lessons/NNNN-slug.html`, self-contained, open with `open <file>`.
- Glossary is canonical; reuse its terms everywhere.
