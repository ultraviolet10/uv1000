# Seams & DI mostly solid; the non-obvious seam (the clock) was the miss

L0004 (seams & dependency injection). Scored 3/4: correct on Q2 (single-source the
schema/columns), Q3 (a pure data-in/data-out function is a feature), Q4 (separate
modules by reason-to-change). Missed Q1 — chose to call datetime.now() inside
run_cycle rather than inject a `now` callable.

**Diagnosis:** the learner reliably spots the *obvious* seams (network clients,
duplicated knowledge, module boundaries) but did not register the CLOCK as a
dependency worth injecting. Time/randomness/env are the easy-to-miss seams: they
don't look like I/O, yet they make code non-deterministic and untestable just as
much as a network call.

**Implication:** when testability comes up again, explicitly enumerate the
non-obvious seams (clock, randomness, env, uuid) rather than only network/db/fs.
The principle is understood; the catalogue of what-counts-as-a-seam is incomplete.
