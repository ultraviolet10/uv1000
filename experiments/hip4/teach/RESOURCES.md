# Strategic Engineering (via HIP-4 → Dune) Resources

## Knowledge

- [Hyperliquid Docs — HIP-4: Outcome Markets](https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips/hip-4-outcome-markets)
  The primary contract we are integrating against. Use for: confirming endpoint
  shapes (but verify with live curl — the docs lag the API).
- [Chainstack — Build a HIP-4 trading bot](https://chainstack.com/how-to-build-hip-4-trading-bot-on-hyperliquid/)
  Practical integration walkthrough. Use for: which `/info` request types exist;
  caveat: it claims an expiry field that the live API does not return.
- [Martin Fowler — Consumer-Driven Contracts / Integration Contract Tests](https://martinfowler.com/articles/practical-test-pyramid.html)
  The discipline behind "verify, don't assume" on an external boundary you don't
  own. Use for: why you test the _real_ response, not your belief about it.
- [Hyrum's Law](https://www.hyrumslaw.com/)
  "With enough users, every observable behaviour of your system will be depended
  on." The flip side: the API's _real_ behaviour is your contract, not its docs.
- [Designing Data-Intensive Applications — Kleppmann (ch. on encoding/evolution, ch. on reliability)](https://dataintensive.net/)
  Foundational for the systems-design lessons. Use for: idempotency, at-least-once
  delivery, schema evolution, forward/backward compatibility (L0002, L0003).
- [The Twelve-Factor App — Config](https://12factor.net/config)
  Why secrets/config live in the environment, never in code. Use for: Stage 0 env
  handling.
- [Dune — Prediction Markets curated catalog](https://docs.dune.com/data-catalog/curated/prediction-markets/overview)
  First-party curated Polymarket (`polymarket_polygon.*`) + Kalshi (`kalshi.*`)
  tables, Dune-maintained, ~24h refresh. Use for: Stage 3 cross-venue volume
  WITHOUT self-ingesting. Caveat: column names verified only in the Dune query
  editor (the SPA hides SQL); treat doc names as candidates.
- [Dune dashboard — HIP-4 vs Polymarket (huskereth)](https://dune.com/huskereth/prediction-markets-hyperliquid-hip-4-vs-polymarket)
  Reference build of our exact comparison. Reconciles volume (HIP-4 USDH 1:1,
  Polymarket native USD, Kalshi reported notional) and openly omits what it can't
  compare (unique traders). Use for: the L0009 apples-to-apples deliverable shape.
- [Kimball — conformed dimensions/facts](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/)
  The warehouse name for cross-system reconciliation: a fact is comparable across
  sources only once grain + definition are conformed. Use for: L0009.

## Wisdom (Communities)

- [Dune Discord / community](https://dune.com/) — for Dune Tables API quirks
  (e.g. the clear-only constraint) and forking existing Polymarket queries (Stage 3).
- [Hyperliquid community / docs Discord] — for HIP-4 API edge cases and the
  open_interest gap on outcome coins.

## Gaps

- No authoritative doc pins down where `#N` outcome-coin _volume_ and
  _open_interest_ come from. We resolved volume empirically (candleSnapshot);
  open_interest still has **no known source**. Track this; revisit if a node /
  indexed provider exposes it.
