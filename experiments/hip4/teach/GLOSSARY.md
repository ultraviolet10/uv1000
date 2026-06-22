# Strategic Engineering (HIP-4 → Dune) Glossary

The canonical language for this workspace. Two clusters: the strategic-skill
vocabulary we are training, and the domain terms of the build itself.

## Strategic skills

**Spec-as-hypothesis**:
Treating a written spec's factual claims as testable guesses, not ground truth.
The senior reflex: identify which claims, if wrong, are expensive to discover
late, and verify those _before_ building on them.
_Avoid_: "the spec says so", trusting the doc

**External contract**:
The real, observed behaviour of a system you depend on but do not control (an
API's actual response shape, a DB's actual guarantees). The contract is what it
_does_, not what its docs _say_.
_Avoid_: "the API should return…", the documented shape

**Verify-don't-assume**:
Confirming an external contract empirically (a live call, a captured sample)
before writing code that parses or relies on it.
_Avoid_: coding to the docs

**Blast radius**:
How far the damage spreads when one component fails or one assumption breaks. A
key lens for deciding where to put safety (e.g. losing the state file vs losing a
single snapshot).
_Avoid_: impact, how bad is it

**Exit criteria**:
A specific, observable condition that proves a stage actually works — designed
_before_ building, and checkable by a test or query.
_Avoid_: "done", "looks good"

**Risk-first sequencing**:
Ordering work so the riskiest, most-likely-to-invalidate-the-plan unknowns are
resolved earliest and cheapest.
_Avoid_: easiest-first, top-to-bottom

**Grain**:
What a single row/value of a fact actually represents — per what, over what
window. `day_ntl_vlm`'s grain is `(coin, day)` even though it sits on a
per-`(coin, time)` snapshot row. Know the grain _before_ you aggregate.
_Avoid_: granularity, level of detail (use "grain")

**Dedupe-before-aggregate**:
Collapse a fact to one row per its true grain _before_ SUM/COUNT, so the
aggregate matches what the metric means. Skipping this is how a SUM silently
double-counts (the ~288× `day_ntl_vlm` trap).
_Avoid_: just-SUM-it

**Cross-system reconciliation**:
Making a metric comparable across two+ systems that each define and grain it
differently, _before_ combining them. The three venues' "volume" (HIP-4 candle
`v×close` both-sides, Polymarket matched USDC, Kalshi reported notional) are one
word for three facts. Reconcile to the most comparable form (shares/trend),
restrict to a fair sub-comparison, and disclose the residual gap.
_Avoid_: just-JOIN-them, "volume is volume"

**Fake precision**:
A precise-looking figure computed over incomparable or approximate inputs, shown
without the caveat that would let a reader discount it. A single "0.7% of
prediction-market volume" over three mismatched denominators is the silent lie
(L0008) in numeric form.
_Avoid_: the bare point-estimate

**Load-bearing assumption**:
The belief a plan rests on such that, if it's false, the plan is wrong. Risk-first
scoping front-loads a cheap check of _this_, not of the hardest task. Stage 3's
was "we must self-ingest Kalshi/Polymarket" — refuted in minutes (Dune curates
them), deleting a whole stage.
_Avoid_: "the riskiest part" (vague), the hardest task

## Data-pipeline plumbing

**Source**:
The upstream system a pipeline reads _from_. Here: the Hyperliquid info API.
_Avoid_: input, origin

**Sink**:
The downstream destination a pipeline writes _to_. Here: the Dune tables. Dedupe
ideally lives at the sink (a database can't be bypassed), unless the sink can't
enforce it (Dune has no UNIQUE/UPSERT) — then it falls to the poller.
_Avoid_: output, target, destination (use "sink")

**At-least-once delivery**:
A retry policy that never loses data but may deliver the same record twice. Safe
only when paired with idempotent writes (a dedupe key).
_Avoid_: retry-until-success

## Domain (HIP-4 → Dune)

**Outcome market**:
A fully-collateralized binary contract on Hyperliquid (HIP-4) that resolves
within a fixed range. Each has two sides.
_Avoid_: prediction market (that's the category, not the instrument)

**#N coin**:
The on-chain symbol for one side of an outcome, where `N = 10·outcome_index +
side_index`. Even side*index = first side (YES), odd = second (NO).
\_Avoid*: ticker, asset id (ambiguous)

**Implied probability**:
The YES mid price, which trades in [0,1]; YES mid + NO mid ≈ 1.0.
_Avoid_: odds, price

**Snapshot**:
One time-stamped row of market state (`time, coin, mid_px, …`) written to
`hip4_snapshots`. The fact table feeding every volume/price metric.

**last_mid_heuristic**:
The settlement method that records a vanished market's final price as its
last-seen mid (since settled markets disappear from the API). Upgradeable to
authoritative once the fills pipeline lands.

**Idempotency**:
The property that running the same ingestion cycle twice produces the same result
(no duplicate rows). Non-negotiable here: dupes silently inflate every metric.
_Avoid_: retry-safe (related but weaker)
