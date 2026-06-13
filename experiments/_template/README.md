# Experiment template

Copy this folder to `experiments/<name>/` to start a new experiment. Each
experiment is a self-contained folder of workspaces, runnable and testable in
isolation, and (when it graduates) publishable to npm.

## What is here

```
_template/
  core/                @exp-template/core  the publishable surface (a plain TS lib here)
    src/index.ts       the package entry (in-repo consumers resolve this raw .ts)
    src/__tests__/      vitest tests (node env)
    package.json        exports + publishConfig dual-exports + tsdown build
    tsconfig.json       extends the repo base (noEmit)
    tsconfig.build.json emit-on override (safety net; tsdown emits dts itself)
    tsdown.config.ts    the one repo-wide build tool, used only at publish
    vitest.config.ts
```

## Conventions to keep

- **Scope every workspace `@exp-<name>/<surface>`** (`core`, `web`, `api`, `worker`).
  Then `pnpm --filter '@exp-<name>/*' run <verb>` and `just exp <name> <verb>`
  target this experiment alone. `@repo/*` is reserved for graduated, repo-wide,
  never-published libs.
- **Zero-build internally, build only to publish.** Top-level `exports` points at
  `./src/index.ts` so other workspaces get instant edits. `publishConfig.exports`
  (plus `main`/`module`/`types`) redirects to `./dist` only inside the npm
  tarball. `files: ["dist"]`, `sideEffects: false`, `prepublishOnly` runs the
  build. `dist/` is gitignored and oxlint-ignored.
- **One build tool: tsdown.** Bundles ESM and emits `.d.ts` in one step, so the
  shared `tsconfig.base.json` keeps `noEmit: true`.
- **Real npm name at publish.** Set the shipping package's `name` to an owned
  scope (e.g. `@ultraviolet10/<name>`) and flip `private` to `false`. Defer
  Changesets and a release workflow until you actually publish.

## Surfaces to add per experiment

- **React component** (`core` as a component): add `react`/`react-dom` (and any
  web3 libs) as `peerDependencies`, keep them as catalog `devDependencies` for
  local typecheck, extend `tsconfig.web.json` for JSX, and use a jsdom
  `vitest.config.ts` for render tests. Choose CSS Modules or vanilla-extract for
  style isolation. Do not use Tailwind in published output.
- **Demo / web** (`web`): copy `apps/web` for a Vite dev harness that mounts the
  component against real providers.
- **API** (`api`): copy `apps/api` only if a server-side proxy, key, or webhook
  is needed.
- **Worker** (`worker`): copy `apps/worker` for a scheduled ingestion or publish
  pipeline (cursor + outbox + drain-tick shutdown already wired).

## Graduation rule

Experiment-local code stays under `@exp-<name>/*`. When a second experiment
needs the same lib, move it to `packages/` and rename it `@repo/*` (raw TS,
private, never published).
