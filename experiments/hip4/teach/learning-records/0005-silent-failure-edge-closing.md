# The silent/semantic-failure edge is closing (L0005 4/4)

L0005 (state as source of truth + graceful degradation). Scored 4/4, including the
high-value items: blast radius (state.json's last_mids is the unrecoverable loss,
not the re-derivable Dune table), atomic writes (tmp+os.replace so a crash never
leaves a half-file), degrade-not-crash (skip cycle on repeated 429), and the
subtle same-filesystem caveat for atomic rename.

**Why this matters:** the learner's tracked weak spot since LR-0002 was _silent /
semantic_ failure — corruption that throws no error (L0002 Q3: redefining a
column's meaning). L0005 deliberately re-hit that family (a half-written state file
= silent corruption) and the learner got all of it, including the non-obvious
cross-filesystem trap. Evidence the instinct has formed, not just been exposed.

**Arc trend:** L0001 1/4 -> L0002 2/4 -> L0003 3/4 -> L0004 3/4 -> L0005 4/4. The
altitude/triage habit is solidifying; structural reasoning is strong and the
silent-failure instinct is now demonstrated.

**Implication for Stage 2:** raise the difficulty. The learner is ready for
genuinely ambiguous design calls (query materialization tradeoffs, honest metric
presentation, where to draw the line on approximations) rather than guided
recognition. Keep one non-obvious-seam / silent-failure beat per lesson to confirm
retention, but the floor has risen.
