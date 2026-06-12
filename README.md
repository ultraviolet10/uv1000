# uv1000

A zero-build TypeScript pnpm monorepo. Hono API + Vite/React web app + shared
packages, with Just as the single command surface and oxlint/oxfmt/lefthook/CI
as quality gates.

## Prerequisites

| Tool | Version                     | Install                                                                                                                                            |
| ---- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node | ≥ 22.5 (see `.nvmrc`)       | `nvm install` (macOS/Linux), [nvm-windows](https://github.com/coreybutler/nvm-windows), or [nodejs.org](https://nodejs.org)                        |
| pnpm | 10.x (see `packageManager`) | `corepack enable` (ships with Node)                                                                                                                |
| just | any recent                  | `brew install just` (macOS) · `cargo install just` · `apt install just` (Debian ≥ 13) · [other options](https://just.systems/man/en/packages.html) |

## Quickstart (60 seconds)

```sh
nvm use                          # match .nvmrc
corepack enable                  # makes the pinned pnpm available
pnpm install                     # also installs the lefthook git hooks
cp .env.api.example .env.api     # local env (gitignored)
just dev                         # api on :3000 + web on :5173
```

Open http://localhost:5173 — the page fetches `/api/health` through the Vite
proxy and shows "API is up".

Run the full quality gate any time with `just check`.

## Commands

Everything goes through `just` (run bare `just` to list recipes):

| Recipe                                                                                 | What it does                                                                  |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `just check`                                                                           | The full gate: typecheck + lint + format check + tests. CI runs exactly this. |
| `just typecheck`                                                                       | `tsc --noEmit` in every workspace package                                     |
| `just lint` / `just lint-fix`                                                          | oxlint (with/without auto-fix)                                                |
| `just fmt` / `just fmt-check`                                                          | oxfmt format / verify formatting                                              |
| `just test`                                                                            | Every package's tests                                                         |
| `just api-test` / `just web-test` / `just db-test` / `just env-test` / `just log-test` | One package's tests                                                           |
| `just dev`                                                                             | api + web dev servers concurrently                                            |
| `just api-dev`                                                                         | API with auto-reload (`node --watch-path`)                                    |
| `just api-start`                                                                       | API once, production-style                                                    |
| `just web-dev`                                                                         | Vite dev server (proxies `/api` → `:3000`)                                    |
| `just web-build`                                                                       | Bundle the web app for deployment                                             |
| `just db-migrate`                                                                      | Apply pending API migrations (idempotent)                                     |

Convention: package.json scripts contain exactly the uniform verbs
(`typecheck`, `test`, plus `dev` for the web app) so `pnpm -r run X` fans out
reliably. Anything with flags, env files, or orchestration lives in the
Justfile. Lefthook and CI invoke `just` recipes — never re-inlined commands.

## Architecture: zero-build TypeScript

There is **no build step** for backend or shared code. No `dist/`, no project
references, no Turborepo.

- Shared packages export raw `.ts` source via their `exports` maps
  (`".": "./src/index.ts"`).
- The API runs via `node --env-file=.env.api --import=tsx src/main.ts`.
- The web app consumes TS directly through Vite.
- `tsc --noEmit` is the only "build" and exists purely as a typecheck gate.

Why: no stale `dist/` ever, cross-package edits are visible instantly without
a watch-compile pipeline, and dev runs the exact same files prod runs.

The one trade-off: everything must execute through tsx or a bundler. If you
ever need a **publishable** package (consumed outside this repo), that package
needs a real build step — add one to it alone, not to the repo.

### Dependency management

All shared external versions live in the `catalog:` section of
`pnpm-workspace.yaml`; packages reference them as `"catalog:"`. Internal
dependencies always use `"workspace:*"`. Version drift between packages is
structurally impossible.

### Workspace layout

```
apps/
  api/        Hono HTTP server (the app template — copy it for new apps)
  web/        Vite + React frontend (full workspace citizen)
packages/
  db/         node:sqlite + Kysely factory and generic migration runner
  env/        Zod env-var helpers (intFromEnv, boolFromEnv, …)
  log/        Logtape wrapper (setupLogging + createLogger)
data/         gitignored runtime state (SQLite DBs, logs)
```

The web app may import shared **types** from `@repo/*` packages, but must
never import `@repo/db` runtime code (it has no SQLite in the browser).

## Playbooks

### Add a new app

1. Copy `apps/api` to `apps/<name>`; rename `"name"` in its `package.json`.
2. Keep the skeleton: `src/main.ts` (boot), `src/env.ts` (eager Zod parse),
   `src/errors.ts`, `src/logger.ts`, `src/routes/`, `src/db/`, `src/__tests__/`.
3. Create `.env.<name>.example` and copy it to `.env.<name>`.
4. Add Justfile recipes: `<name>-dev`, `<name>-start`, `<name>-test`, and a
   `db-migrate` variant if it has its own database.
5. Run `pnpm install`, then `just check`.

### Add a new shared package

1. Create `packages/<name>/` with `package.json`
   (`"name": "@repo/<name>"`, `"private": true`, `"type": "module"`,
   `exports: { ".": "./src/index.ts" }`, `typecheck` + `test` scripts),
   `tsconfig.json` (`{ "extends": "../../tsconfig.base.json", "include": ["src/**/*.ts"] }`),
   and `vitest.config.ts` (copy from `packages/env`).
2. Write `src/index.ts` and at least one test in `src/__tests__/`.
3. Consume it with `"@repo/<name>": "workspace:*"` and run `pnpm install`.

### Add a migration

1. Create `apps/api/src/db/migrations/NNN-description.ts` with the next
   number. Export `up(db)`; `down()` is a documented no-op — migrations are
   **additive-only**; to undo, write a new forward migration.
2. Update the table interfaces in `apps/api/src/db/schema.ts` to match.
3. Run `just db-migrate` (idempotent — safe to run twice).
4. Tests pick it up automatically: `setupDb()` runs the real migration chain.

### Add a catalog dependency

1. Add `name: ^x.y.z` to the `catalog:` section of `pnpm-workspace.yaml`.
2. Reference it as `"<name>": "catalog:"` in each package.json that needs it.
3. Run `pnpm install`.

### Add an env var

1. Add it to the schema in `apps/api/src/env.ts` (use `@repo/env` helpers for
   non-string types; give it a default or make it required).
2. Document it in `.env.api.example` with a commented placeholder — never a
   real value.
3. Set the real value in your local `.env.api` (gitignored).

## Testing

- Each package has its own minimal `vitest.config.ts` (`globals: true`,
  `environment: "node"`). Test files still import `describe/it/expect` from
  `vitest` explicitly so typechecking needs no extra `types` entry.
- API tests use `setupDb()` from `src/__tests__/fixtures.ts`: an **in-memory
  SQLite database with the real migration chain applied**. No mocking the DB.
- Factory fixtures follow `createTestX(overrides: Partial<X> = {}): X` with
  `...overrides` spread last.
- If LLM-dependent tests appear later, quarantine them: name them
  `*.ai.test.ts`, exclude that pattern from the default vitest config, run
  them from a separate `vitest.ai.config.ts`, and `describe.skip` in-file when
  the API key is absent. (Not scaffolded until needed.)

## Conventions

- **Error classes**: `export class XError extends Error { override name = "XError" as const }`;
  always wrap underlying failures with `{ cause: originalError }`.
- **Migrations**: additive-only, `NNN-description.ts`, no-op `down()`.
- **Imports**: node-run code (api, packages) uses `.js` extensions on relative
  imports (`./env.js` → TS resolves the `.ts` source); the web app uses
  extensionless imports (bundler-resolved).
- **Boot sequence** (every app's `main.ts`): `setupLogging` → log startup
  config → run migrations → `createDb` → wire routes → listen → register
  SIGINT/SIGTERM handlers that close the server and `db.destroy()` →
  `main().catch(...)` with a fatal exit.
- **Logging**: per-subsystem loggers from `@repo/log`
  (`createLogger("api", "db")`), structured placeholders
  (`log.info("port {port}", { port })`).
- **Env**: eager validation — `envSchema.parse(process.env)` at module load,
  so bad config crashes the process at startup, never mid-request.

## Quality gates

- **Pre-commit** (lefthook, installed by `pnpm install`): format check, lint,
  typecheck — in parallel. Tests stay in CI to keep commits fast.
- **CI** (GitHub Actions): `pnpm install --frozen-lockfile && just check` on
  pushes to `main` and all PRs, with in-progress runs cancelled.
- **oxlint**: correctness = error; suspicious/perf = warn; complexity budgets
  (400 lines/file, 100 lines/function, 5 params, complexity 20) = error. Zero
  rule-level disables to start — any future disable must carry a comment
  explaining why.
- **oxfmt**: default settings, no config file; pinned by the devDependency.

## Deliberately absent (and when to add it)

| Thing                          | Add it when                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Build step / `dist/`           | A package must be published to npm or consumed outside this repo — add a build to that package only.    |
| Turborepo / Nx                 | `just check` gets slow enough to need caching/task graphs (roughly >10 packages or >1 min cold).        |
| Changesets                     | You publish versioned packages externally.                                                              |
| Docker / deploy files          | You have a deploy target; keep images per-app, not monolithic.                                          |
| Tailwind / component libraries | Real UI work starts — decide then, not now.                                                             |
| jsdom + Testing Library        | You test rendered component behavior, not just logic.                                                   |
| Postgres                       | SQLite's single-writer model becomes the bottleneck — swap the dialect inside `@repo/db`, keep its API. |

## License

MIT — see [LICENSE](./LICENSE).
