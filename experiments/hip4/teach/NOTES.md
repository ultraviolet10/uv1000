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

Stage 0-1 arc complete. Trend: 1 -> 2 -> 3 -> 3 -> 4.

### Stage 2 (raised baseline — genuinely ambiguous design calls)

- [x] L0006 — Honest metric modeling (grain, dedupe-before-sum, silent 288x) — scored 4/4
- [x] L0007 — Query design & materialization (CTE drift, materialize-when, staleness) — scored 4/4
- [x] L0008 — Presenting data honestly / falsifiable claims — scored 4/4

Stage 2 arc complete. Trend overall: 1 -> 2 -> 3 -> 3 -> 4 -> 4 -> 4 -> 4. FOUR
consecutive 4/4 at the raised baseline. The SILENT/SEMANTIC-failure edge (tracked
since L0002 Q3) is now OWNED — confirmed across schema, state, metric aggregation,
CTE drift, and framing/labeling. Stop running retention beats for it; stop
pre-defining vocabulary (lexical gaps closed). Next push (Stage 3+): risk-first
sequencing / scoping under open ambiguity (L0001's original weak area, never
re-stressed at altitude), and cross-system tradeoffs (reconciling two sources whose
grains/definitions disagree). Consider shifting from quizzing toward reviewing the
learner's own plans. See learning-records/0006..0008.

### Stage 3 (comparative — risk-first + cross-system)

- [x] L0010 — risk-first scoping. **DEMONSTRATED LIVE before any quiz**: handed a
  3-option ingestion plan, the learner proactively asked to research existing
  Dune Polymarket/Kalshi tables first. That refuted the plan's load-bearing
  assumption ("we must self-ingest") and deleted the whole ingestion stage. This
  is L0001's original weak area now at full strength, unprompted. Record 0009.
  Lesson authored as reinforcement + a Stage-4 transfer beat.
- [ ] L0009 — apples-to-apples / cross-system reconciliation (3 volume defs).
  Lesson authored + opened; quiz not yet taken. Write record AFTER engagement.

NOTE on numbering: records are sequential and reference lessons by Lxxxx label;
they no longer map 1:1 to lesson numbers (record 0009 covers lesson L0010, because
risk-first was demonstrated first chronologically). The apples-to-apples record
will be the next one written, covering L0009.

The plan-review posture worked: the learner named the risk-ordering and the
verify-the-contract move themselves. Continue reviewing their plans over quizzing.

## Open teaching threads

- L0003 idempotency decision: RESOLVED — chose Option B (append + poller-side guard).
- Stage-2 teach-then-decide checkpoints, RESOLVED with the user: taxonomy
  (crypto|macro|sports|other), parse full structured fields, markets clear+reinsert.

## Conventions

- Lessons: `lessons/NNNN-slug.html`, self-contained, open with `open <file>`.
- Glossary is canonical; reuse its terms everywhere.
