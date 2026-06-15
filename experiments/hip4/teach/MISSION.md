# Mission: Strategic engineering, learned through the HIP-4 → Dune build

## Why

I believe AI now does most tactical, on-the-ground coding. The leverage has moved
up the stack to the work AI is _worst_ at and seniors are _best_ at: planning,
scoping, systems design, codebase design, and QA judgment. I want to deliberately
train those muscles, using this real HIP-4 → Dune pipeline as the gym, so that I
operate at a senior level in an AI-era team rather than competing with AI at typing.

## Success looks like

- I can read a spec and instinctively separate its _claims_ from its _facts_ —
  and know which claims to verify before writing a line of code.
- I can decompose an ambiguous build into independently-shippable stages
  sequenced by risk, and defend the sequencing.
- I can make and articulate a systems-design tradeoff (idempotency strategy,
  schema evolution, failure isolation) without hand-waving.
- I can look at a module boundary and say why complexity belongs on this side of
  the seam, not that one.
- I can define exit criteria that actually prove a thing works, and design the
  test that checks them.

## Constraints

- Lessons interleave with a _real_ build (Stage 0-1 of HIP-4 → Dune). Each lesson
  is short, tied to a decision we are actually making, and leaves a tangible win.
- Teaching focus, in priority order: systems design, planning & scoping,
  codebase design. (QA is practiced throughout but is not the headline.)
- I learn best by being shown the real artifact, then doing the judgment myself.

## Out of scope (for now)

- The tactical Python/SQL syntax itself — assume I can read it or ask inline.
- Stages 2-5 deep-dives until Stage 0-1 are built and understood.
- Dashboard/visualization craft (deferred to Stage 2).
