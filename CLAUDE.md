# CLAUDE.md

Single canonical agent doc for this repo. Keep it accurate; update it when the
structure or conventions change. Human-oriented detail lives in README.md.
AGENTS.md is a symlink to this file.

## Communication protocol

- **No emdashes.** Use commas, parentheses, or separate sentences.
- **Be extremely concise.** Maximize information density. Sacrifice complete
  sentences, articles (a/an/the), and grammatical formality for brevity. Use
  fragments, bullets, technical shorthand. Examples:
  - `Building with forge build`, not "I will now proceed to build the project".
  - `Test failed: type mismatch`, not "The test has failed because there is a
    type mismatch error".
  - `Feature implemented`, not "I have successfully completed the implementation".
- Apply the protocol throughout: explanations, status updates, error
  descriptions. Every word earns its token cost.
- Keep AGENTS.md (this file) in active context for the full session; re-open
  before substantial edits if context may have drifted.
- Surface blockers and risks first; include `file:line` when citing issues.
- If unsure, ask one precise question rather than many.
- Pause to confirm intent before assumptions; do not guess.
- For reviews, clarify scope first.

## What this repo is

A home for a string of experiments. Each experiment lives in its own folder and
may eventually be published to npm. Underneath is a zero-build TypeScript pnpm
monorepo: no dist/, no compile step. Shared packages export raw `.ts` via
`exports` maps; apps run via `node --env-file=.env.<app> --import=tsx`.
`tsc --noEmit` is the only "build". Publishable packages are the one exception
(see Publishing below).

## Layout

```
apps/                   durable shared infra (copy these to start a new app)
  api/                  Hono server template
    src/main.ts         boot: setupLogging -> migrate -> createDb -> routes -> listen -> signals
    src/env.ts          eager Zod parse of process.env (crash at import on bad config)
    src/errors.ts       ApiError + domain errors
    src/routes/         route factories taking deps explicitly: healthRoutes(db)
    src/db/             schema.ts, queries.ts, migrate.ts, migrations/
    src/__tests__/      fixtures.ts (setupDb + factories) + tests
  worker/               scheduled-worker template (copy for ingestion/cron pipelines)
    src/run.ts          one async tick run(deps) -> RunSummary (pull -> stage -> drain)
    src/main.ts         boot: setupLogging -> migrate -> createDb -> scheduler; --once flag
    src/db/             ingest_cursor + outbox tables, claim/mark-published queries
  web/                  Vite + React SPA; proxies /api -> :3000
packages/               graduated repo-wide @repo/* libs (raw TS, private, never published)
  db/    @repo/db       node:sqlite + Kysely dialect; createDb<T>(url) -> { db, sqlite }
                        @repo/db/migrate -> runMigrations(urlOrKyselyInstance, folder)
  env/   @repo/env      intFromEnv / floatFromEnv / boolFromEnv / csvFromEnv (string defaults)
  http/  @repo/http     fetch wrapper: timeout, backoff+jitter, 429/Retry-After, HttpError,
                        createLimiter, paginate
  log/   @repo/log      setupLogging(appName, {level?, file?}) + createLogger(...category)
experiments/<name>/     one experiment, a folder of @exp-<name>/* workspaces
  _template/            copy-me skeleton (core = publishable package shape)
data/                   gitignored runtime state (SQLite DBs, logs)
```

## Commands (always via just; never re-inline)

- `just check` - full gate (typecheck, lint, fmt-check, test). CI runs this.
- `just typecheck` / `just lint` / `just lint-fix` / `just fmt` / `just fmt-check` / `just test`
- `just api-test` / `just web-test` / `just worker-test` / `just http-test` / `just db-test` / `just env-test` / `just log-test`
- `just dev` (api + web) / `just api-dev` / `just api-start` / `just web-dev` / `just web-build`
- `just worker-dev` / `just worker-start` / `just worker-once` / `just worker-migrate`
- `just db-migrate` - idempotent
- `just exp <name> <verb>` - run a package script across one experiment, e.g. `just exp lifi-checkout test`
- `just exp-check <name>` / `just exp-build <name>` - typecheck+test / build one experiment

Package scripts are only the uniform verbs (`typecheck`, `test`; web also has
`dev`; publishable packages add `build`) so `pnpm -r run X` fans out.
Flags/env/orchestration live in the Justfile only.

## Hard rules

- **Dependencies**: external versions go in the `catalog:` of
  `pnpm-workspace.yaml`, referenced as `"catalog:"`. Internal deps are
  `"workspace:*"`. Never pin a version in a package.json. This holds for all new
  deps (web3, build tools, test libs).
- **Experiment scope**: every workspace inside an experiment is named
  `@exp-<name>/<surface>` (`core`, `web`, `api`, `worker`). Then
  `pnpm --filter '@exp-<name>/*'` and `just exp <name> ...` isolate it. `@repo/*`
  is workspace-only and never published.
- **Graduation**: experiment-local code stays `@exp-*` until a second experiment
  needs it, then it moves to `packages/` and is renamed `@repo/*` (raw TS,
  private, never published). Publishable code stays inside its experiment under
  `@exp-*` with `publishConfig`.
- **Migrations are additive-only.** New file `NNN-description.ts`, then update
  `schema.ts`. `down()` is always a no-op:

  ```ts
  // Migrations are additive-only; down is a documented no-op.
  // To undo a migration, write a new forward migration.
  export async function down(): Promise<void> {}
  ```

- **Error classes**:
  `export class XError extends Error { override name = "XError" as const }`,
  always wrapping with `{ cause: originalError }`.
- **Imports**: node-run code uses `.js` extensions on relative imports
  (`./env.js` resolves to `env.ts`); web code uses extensionless imports.
- **Test fixtures**: `setupDb()` = `createDb(":memory:")` + the real migration
  chain. Factories are `createTestX(overrides: Partial<X> = {}): X` with
  `...overrides` last. Tests import `describe/it/expect` from `vitest`
  explicitly. LLM-dependent tests (if ever added) are quarantined as
  `*.ai.test.ts` with a separate `vitest.ai.config.ts`.
- **Worker boot/shutdown** (distinct from HTTP): a scheduler runs one async
  `run(deps) -> RunSummary` tick on an interval, or once with `--once` (for
  external cron). Graceful shutdown flips a `stopping` flag, awaits the in-flight
  tick within a bounded grace, then `db.destroy()`. Publishing is at-least-once
  via a `dedup_key UNIQUE` outbox and a claim/mark-published transaction. Hard
  failures exit non-zero and emit one structured `RunSummary` line.
- **Web never imports `@repo/db` runtime code** - shared types only.
- **Env files**: real values only in gitignored `.env.<app>`; examples carry
  placeholders only.
- **New oxlint disables** must carry a comment explaining why.
- **Node >= 22.5** (node:sqlite floor). Don't lower `engines`.

## Publishing (only for packages that ship to npm)

One build tool repo-wide: **tsdown** (bundles ESM + emits `.d.ts`, so the shared
`tsconfig.base.json` keeps `noEmit: true`). The dual raw-.ts / dist problem is
solved with `publishConfig`, not by changing the top-level `exports`:

- Top-level `exports` stays `./src/index.ts` (in-repo consumers get instant edits).
- `publishConfig.exports` / `main` / `module` / `types` redirect to `./dist/*`
  inside the published tarball only.
- Add `files: ["dist"]`, `sideEffects: false`, a real `version`, a real npm name
  (owned scope, e.g. `@ultraviolet10/<name>`), flip `private` to `false`,
  `prepublishOnly` runs the build. `dist/` is gitignored + oxlint-ignored.

See `experiments/_template/core` for the shape. Changesets and a release workflow
are deferred until the first experiment actually publishes.

## Verification

`pnpm install && just check` must be green before any change is done.
Pre-commit (lefthook) runs fmt-check + lint + typecheck; tests run in CI. Each
pre-commit job sources `.lefthookrc` first to repair `PATH` so commits launched
from a GUI/editor (stripped `PATH`) still find `just`, `node`, and `pnpm`.

## Deliberately absent (and when to add it)

| Thing                     | Add it when                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| Build step / `dist/`      | A package ships to npm. Add tsdown + publishConfig to that package only.                               |
| Changesets / release.yml  | The first experiment is ready to publish versioned packages.                                           |
| Turborepo / Nx            | `just check` gets slow (roughly >10 packages or >1 min cold).                                          |
| Tailwind / component libs | Real UI work starts; decide per experiment, not globally.                                              |
| jsdom + Testing Library   | An experiment tests rendered component behavior (add to that package).                                 |
| Postgres                  | SQLite's single-writer model becomes the bottleneck; swap the dialect inside `@repo/db`, keep its API. |
