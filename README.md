# uv1000

A monorepo of experiments. Each experiment lives in its own folder, is runnable
and testable in isolation, and may eventually be published to npm. Underneath is
a zero-build TypeScript pnpm monorepo: Hono API + Vite/React web + a scheduled
worker template + shared packages, with Just as the single command surface and
oxlint/oxfmt/lefthook/CI as quality gates.

## Prerequisites

| Tool | Version                     | Install                                                                                                                                          |
| ---- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node | >= 22.5 (see `.nvmrc`)      | `nvm install` (macOS/Linux), [nvm-windows](https://github.com/coreybutler/nvm-windows), or [nodejs.org](https://nodejs.org)                      |
| pnpm | 10.x (see `packageManager`) | `corepack enable` (ships with Node)                                                                                                              |
| just | any recent                  | `brew install just` (macOS), `cargo install just`, `apt install just` (Debian >= 13), [other options](https://just.systems/man/en/packages.html) |

## Quickstart (60 seconds)

```sh
nvm use                          # match .nvmrc
corepack enable                  # makes the pinned pnpm available
pnpm install                     # also installs the lefthook git hooks
cp .env.api.example .env.api     # local env (gitignored)
just dev                         # api on :3000 + web on :5173
```

Open http://localhost:5173. The page fetches `/api/health` through the Vite
proxy and shows "API is up".

Run the full quality gate any time with `just check`.

## Commands

Everything goes through `just` (run bare `just` to list recipes):

| Recipe                                       | What it does                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------ |
| `just check`                                 | Full gate: typecheck + lint + format check + tests. CI runs exactly this.      |
| `just typecheck`                             | `tsc --noEmit` in every workspace package                                      |
| `just lint` / `just lint-fix`                | oxlint (with/without auto-fix)                                                 |
| `just fmt` / `just fmt-check`                | oxfmt format / verify formatting (also formats markdown)                       |
| `just test`                                  | Every package's tests                                                          |
| `just <pkg>-test`                            | One package: `api`, `web`, `worker`, `http`, `db`, `env`, `log`                |
| `just dev`                                   | api + web dev servers concurrently                                             |
| `just api-dev` / `api-start`                 | API with auto-reload / once, production-style                                  |
| `just worker-dev` / `worker-start`           | Worker continuous tick loop, with/without auto-reload                          |
| `just worker-once`                           | Run a single worker tick and exit (for external cron)                          |
| `just worker-migrate` / `db-migrate`         | Apply pending migrations (idempotent)                                          |
| `just web-dev` / `web-build`                 | Vite dev server (proxies `/api`) / production bundle                           |
| `just exp <name> <verb>`                     | Run a package script across one experiment, e.g. `just exp lifi-checkout test` |
| `just exp-check <name>` / `exp-build <name>` | Typecheck+test / build one experiment in isolation                             |

Convention: package.json scripts contain exactly the uniform verbs (`typecheck`,
`test`, plus `dev` for web and `build` for publishable packages) so
`pnpm -r run X` fans out reliably. Anything with flags, env files, or
orchestration lives in the Justfile. Lefthook and CI invoke `just` recipes,
never re-inlined commands.

## Architecture: zero-build TypeScript

There is no build step for backend or shared code. No `dist/`, no project
references, no Turborepo.

- Shared packages export raw `.ts` source via their `exports` maps
  (`".": "./src/index.ts"`).
- The API and worker run via `node --env-file=... --import=tsx`.
- The web app consumes TS directly through Vite.
- `tsc --noEmit` is the only "build" and exists purely as a typecheck gate.

Why: no stale `dist/` ever, cross-package edits are visible instantly without a
watch-compile pipeline, and dev runs the exact same files prod runs.

The one exception is a **publishable** package (consumed outside this repo). It
gets a real build via tsdown, scoped to that package alone (see Publishing). The
rest of the repo stays zero-build.

### Dependency management

All shared external versions live in the `catalog:` section of
`pnpm-workspace.yaml`; packages reference them as `"catalog:"`. Internal
dependencies always use `"workspace:*"`. Version drift between packages is
structurally impossible.

### Workspace layout

```
apps/         durable shared infra (copy these to start a new app)
  api/        Hono HTTP server template
  worker/     scheduled-worker template (cursor + outbox + drain-tick shutdown)
  web/        Vite + React frontend
packages/     graduated repo-wide @repo/* libs (raw TS, private, never published)
  db/         node:sqlite + Kysely factory and generic migration runner
  env/         Zod env-var helpers (intFromEnv, boolFromEnv, ...)
  http/        fetch wrapper (timeout, backoff+jitter, 429/Retry-After, limiter, paginate)
  log/         Logtape wrapper (setupLogging + createLogger)
experiments/  one experiment per folder, a set of @exp-<name>/* workspaces
  _template/  copy-me skeleton (core = the publishable package shape)
data/         gitignored runtime state (SQLite DBs, logs)
```

`@exp-<name>/*` names an experiment's own workspaces (filterable, deletable as a
unit). `@repo/*` names graduated, repo-wide, never-published libs. The web app
may import shared **types** from `@repo/*`, but never `@repo/db` runtime code (no
SQLite in the browser).

## Playbooks

### Add an experiment

1. Copy `experiments/_template/` to `experiments/<name>/`.
2. Rename each workspace to `@exp-<name>/<surface>` (`core`, and optionally
   `web`, `api`, `worker`).
3. Add surfaces as needed: copy `apps/web` for a demo, `apps/api` for a server,
   `apps/worker` for a pipeline. Keep them under `experiments/<name>/`.
4. Run `pnpm install`, then `just exp-check <name>`.

### Add a publishable experiment package

1. Start from `experiments/_template/core` (it has the shape pre-wired).
2. Give it a real npm `name` (owned scope, e.g. `@ultraviolet10/<name>`) and a
   real `version`; flip `private` to `false` when ready to publish.
3. Keep top-level `exports` at `./src/index.ts`; `publishConfig.exports` (plus
   `main`/`module`/`types`) points at `./dist`. `files: ["dist"]`,
   `sideEffects: false`, `prepublishOnly` runs `tsdown`.
4. For a React component: add `react`/`react-dom` (and web3 libs) as
   `peerDependencies`, keep them as catalog `devDependencies` for local
   typecheck, and use a jsdom `vitest.config.ts` for render tests.
5. `just exp-build <name>` to produce `dist/`. Defer Changesets and a release
   workflow until you actually publish.

### Add a new app

1. Copy `apps/api` (HTTP) or `apps/worker` (scheduled pipeline) to `apps/<name>`;
   rename `"name"` in its `package.json`.
2. Keep the skeleton: `src/main.ts` (boot), `src/env.ts` (eager Zod parse),
   `src/errors.ts`, `src/logger.ts`, `src/db/`, `src/__tests__/`. The api adds
   `src/routes/`; the worker adds `src/run.ts`.
3. Create `.env.<name>.example` and copy it to `.env.<name>`.
4. Add Justfile recipes: `<name>-dev`, `<name>-start`, `<name>-test`, and a
   migrate variant if it has its own database.
5. Run `pnpm install`, then `just check`.

### Add a new shared package

1. Create `packages/<name>/` with `package.json` (`"name": "@repo/<name>"`,
   `"private": true`, `"type": "module"`, `exports: { ".": "./src/index.ts" }`,
   `typecheck` + `test` scripts), `tsconfig.json`
   (`{ "extends": "../../tsconfig.base.json", "include": ["src/**/*.ts"] }`), and
   `vitest.config.ts` (copy from `packages/env`).
2. Write `src/index.ts` and at least one test in `src/__tests__/`.
3. Consume it with `"@repo/<name>": "workspace:*"` and run `pnpm install`.

### Add a migration

1. Create `<app>/src/db/migrations/NNN-description.ts` with the next number.
   Export `up(db)`; `down()` is a documented no-op. Migrations are
   additive-only; to undo, write a new forward migration.
2. Update the table interfaces in `<app>/src/db/schema.ts` to match.
3. Run `just db-migrate` (api) or `just worker-migrate` (worker). Idempotent.
4. Tests pick it up automatically: `setupDb()` runs the real migration chain.

### Add a catalog dependency

1. Add `name: ^x.y.z` to the `catalog:` section of `pnpm-workspace.yaml`.
2. Reference it as `"<name>": "catalog:"` in each package.json that needs it.
3. Run `pnpm install`.

### Add an env var

1. Add it to the schema in `<app>/src/env.ts` (use `@repo/env` helpers for
   non-string types; give it a default or make it required).
2. Document it in `.env.<app>.example` with a commented placeholder, never a real
   value.
3. Set the real value in your local `.env.<app>` (gitignored).

## Testing

- Each package has its own minimal `vitest.config.ts` (`globals: true`,
  `environment: "node"`). Test files import `describe/it/expect` from `vitest`
  explicitly so typechecking needs no extra `types` entry.
- DB-backed tests use `setupDb()` from `src/__tests__/fixtures.ts`: an in-memory
  SQLite database with the real migration chain applied. No mocking the DB.
- Factory fixtures follow `createTestX(overrides: Partial<X> = {}): X` with
  `...overrides` spread last.
- The worker's outbox queries and the `run()` tick are tested against
  `setupDb()`, including idempotent staging and at-least-once drain behavior.
- `@repo/http` tests stub global `fetch` and inject `sleep` for deterministic
  retry/backoff assertions, no real network.
- If LLM-dependent tests appear later, quarantine them: name them
  `*.ai.test.ts`, exclude that pattern from the default vitest config, run them
  from a separate `vitest.ai.config.ts`, and `describe.skip` in-file when the API
  key is absent. (Not scaffolded until needed.)

## Conventions

- **Error classes**: `export class XError extends Error { override name = "XError" as const }`;
  always wrap underlying failures with `{ cause: originalError }`.
- **Migrations**: additive-only, `NNN-description.ts`, no-op `down()`.
- **Imports**: node-run code (api, worker, packages) uses `.js` extensions on
  relative imports (`./env.js` resolves the `.ts` source); the web app uses
  extensionless imports (bundler-resolved).
- **API boot** (`apps/api/src/main.ts`): `setupLogging` -> log startup config ->
  run migrations -> `createDb` -> wire routes -> listen -> SIGINT/SIGTERM
  handlers that close the server and `db.destroy()`.
- **Worker boot** (`apps/worker/src/main.ts`): `setupLogging` -> migrate ->
  `createDb` -> start scheduler. A single `run(deps) -> RunSummary` tick runs on
  an interval, or once with `--once` (external cron). Graceful shutdown flips a
  `stopping` flag, awaits the in-flight tick within a bounded grace, then
  `db.destroy()`. Publishing is at-least-once via a `dedup_key UNIQUE` outbox and
  a claim/mark-published transaction; hard failures exit non-zero.
- **Logging**: per-subsystem loggers from `@repo/log`
  (`createLogger("api", "db")`), structured placeholders
  (`log.info("port {port}", { port })`).
- **Env**: eager validation, `envSchema.parse(process.env)` at module load, so
  bad config crashes the process at startup, never mid-request.

## Quality gates

- **Pre-commit** (lefthook, installed by `pnpm install`): format check, lint,
  typecheck, in parallel. Tests stay in CI to keep commits fast.
- **CI** (GitHub Actions): `pnpm install --frozen-lockfile && just check` on
  pushes to `main` and all PRs, with in-progress runs cancelled.
- **oxlint**: correctness = error; suspicious/perf = warn; complexity budgets
  (400 lines/file, 100 lines/function, 5 params, complexity 20) = error. Any
  rule-level disable must carry a comment explaining why.
- **oxfmt**: default settings, no config file; pinned by the devDependency. Also
  formats markdown, so run `just fmt` after editing docs.

## Publishing

One build tool repo-wide: tsdown (bundles ESM + emits `.d.ts`, so
`tsconfig.base.json` keeps `noEmit: true`). The dual raw-.ts / dist problem is
solved with `publishConfig`: top-level `exports` stays at `./src/index.ts` for
in-repo dev, while `publishConfig` redirects to `./dist/*` only in the published
tarball. See `experiments/_template/core` and the "Add a publishable experiment"
playbook. Changesets and a release workflow are deferred until the first publish.

## License

MIT, see [LICENSE](./LICENSE).
