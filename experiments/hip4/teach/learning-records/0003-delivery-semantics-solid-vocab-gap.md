# Delivery semantics understood; only the source/sink vocabulary was missing

L0003 (idempotency & at-least-once delivery). Learner scored 3/4: correct on Q1
(at-least-once -> duplicate rows), Q3 (state file becomes correctness-critical
under Option B), Q4 (clear+reinsert fits the tiny re-derivable pk_volumes). Missed
Q2 only, and asked directly: "what does 'sink' refer to?"

**Diagnosis:** this is a vocabulary gap, not a conceptual one. The learner grasped
the hard ideas (silent duplicate corruption, where correctness now lives, matching
strategy to table) but had not met source/sink terminology. Added Source / Sink /
At-least-once delivery to the glossary.

**Decision made:** learner chose Option B (append-only + poller-side guard) for the
snapshot writer — the recommended, scalable choice. Building around it.

**Implication:** the conceptual model for idempotency/delivery is solid; don't
re-teach it. Going forward, introduce a term explicitly the first time it's load-
bearing rather than assuming it. The learner reasons well when the vocabulary is
defined; gaps are lexical, closing fast.
