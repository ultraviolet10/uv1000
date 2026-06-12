# CLAUDE.md

Single canonical agent doc for this repo. Keep it accurate; update it when the
structure or conventions change. Human-oriented detail lives in README.md.

## What this repo is

Zero-build TypeScript pnpm monorepo. No dist/, no compile step: shared
packages export raw `.ts` via `exports` maps; apps run via
`node --env-file=.env.<app> --import=tsx`. `tsc --noEmit` is the only "build".

## Layout

```
apps/
  api/                    Hono server — THE app template; copy it for new apps
    src/main.ts           boot: setupLogging → migrate → createDb → routes → listen → signal handlers
    src/env.ts            eager Zod parse of process.env (crash at import on bad config)
    src/errors.ts         ApiError + domain errors
    src/logger.ts         per-subsystem loggers from @repo/log
    src/routes/health.ts  factory taking db explicitly: healthRoutes(db)
    src/db/schema.ts      Kysely table interfaces (keep in lockstep with migrations)
    src/db/queries.ts     query layer (stub)
    src/db/migrate.ts     exports migrationFolder + migrate(); direct-runnable via tsx
    src/db/migrations/    NNN-description.ts, additive-only
    src/__tests__/        fixtures.ts (setupDb + factories) + tests
  web/                    Vite + React; full workspace citizen; proxies /api → :3000
packages/
  db/    @repo/db   node:sqlite + Kysely dialect; createDb<T>(url) → { db, sqlite };
                    @repo/db/migrate → runMigrations(urlOrKyselyInstance, folder)
  env/   @repo/env  intFromEnv / floatFromEnv / boolFromEnv / csvFromEnv (string defaults)
  log/   @repo/log  setupLogging(appName, {level?, file?}) + createLogger(...category)
data/                gitignored runtime state (SQLite DBs, logs)
```

## Commands (always via just; never re-inline)

- `just check` — full gate (typecheck, lint, fmt-check, test). CI runs this.
- `just typecheck` / `just lint` / `just lint-fix` / `just fmt` / `just fmt-check` / `just test`
- `just api-test` / `just web-test` / `just db-test` / `just env-test` / `just log-test`
- `just dev` (api + web) / `just api-dev` / `just api-start` / `just web-dev` / `just web-build`
- `just db-migrate` — idempotent

Package scripts are only the uniform verbs (`typecheck`, `test`; web also has
`dev`) so `pnpm -r run X` fans out. Flags/env/orchestration live in the
Justfile only.

## Hard rules

- **Dependencies**: external versions go in the `catalog:` of
  `pnpm-workspace.yaml`, referenced as `"catalog:"`. Internal deps are
  `"workspace:*"`. Never pin a version in a package.json.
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
- **Web never imports `@repo/db` runtime code** — shared types only.
- **Env files**: real values only in gitignored `.env.<app>`; examples carry
  placeholders only.
- **New oxlint disables** must carry a comment explaining why.
- **Node ≥ 22.5** (node:sqlite floor). Don't lower `engines`.

## Verification

`pnpm install && just check` must be green before any change is done.
Pre-commit (lefthook) runs fmt-check + lint + typecheck; tests run in CI.
