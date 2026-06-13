# Napkin

## Corrections

| Date       | Source | What Went Wrong                                                                                                                              | What To Do Instead                                    |
| ---------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 2026-06-12 | self   | Imported `Migrator`/`FileMigrationProvider`/`MigrationResult` from `"kysely"` - kysely 0.29 stubs them there with a KyselyTypeError          | Import migration APIs from `"kysely/migration"`       |
| 2026-06-12 | self   | Used `export {}` to make a stub file a module - oxlint unicorn flags empty export specifiers, and a comments-only file trips `no-empty-file` | Stub files need at least one real export with content |

## User Preferences

- Do NOT commit or push anything unless explicitly asked (2026-06-13).
- No emdashes anywhere in this repo (code, docs, comments). Use commas, parens, or `-`.
- Communication protocol now lives in CLAUDE.md: be extremely concise, drop articles, fragments over sentences. Applies to in-repo work.
- Repo is a "string of experiments"; each experiment is its own folder under `experiments/<name>/`, eventually publishable to npm.

## Patterns That Work

- Audit-before-plan: ran a 4-agent Opus 4.8 readiness workflow against two target archetypes before changing the scaffold. Verdict drove the structure.
- Template workspaces stay honest by being real installed workspaces (matched by globs), so `just check` typechecks/tests them and they never rot.

## Patterns That Don't Work

- (approaches that failed and why)

## Domain Notes

- 2026-06-12: Fresh repo (uv1000) scaffolded via monorepo-scaffolder agent - pnpm zero-build monorepo (Just, oxlint/oxfmt, lefthook, Vitest, Kysely/SQLite, Hono API, Vite React web).
- oxfmt also formats Markdown (pads table columns) - run `just fmt` after editing .md files or pre-commit fmt-check fails.
- `node:sqlite` emits an ExperimentalWarning on every run - harmless noise, expected.
- CLAUDE.md is the canonical agent doc; AGENTS.md is a symlink to it. README.md has the human playbooks.
- Workspace globs: `packages/*` (graduated repo-wide libs), `apps/*` (api/web/worker templates), `experiments/*/*` (each experiment a folder of scoped workspaces).
- Worker archetype: `apps/worker` template = scheduler + `run(deps)->RunSummary` tick + `--once` + drain-tick graceful shutdown + dedup_key outbox (at-least-once).
- Shared HTTP: `@repo/http` (fetch wrapper, timeout/backoff+jitter/429-Retry-After/HttpError/createLimiter/paginate). Tests stub global fetch + inject sleep.
- Publish path: tsdown (catalog ^0.22.2) + publishConfig dual-exports (top-level exports stays ./src; publishConfig->./dist). Only publishable experiment packages get a build. tsdown pulls esbuild (build script ignored on install, fine).
- Kysely claim-then-update returns the pre-update snapshot; map returned rows to reflect the attempts bump (caught by test).
- GUI/editor git commits run hooks with a stripped PATH (no /opt/homebrew/bin, no ~/Library/pnpm), so `just`/`node`/`pnpm` are not found (exit 127). Fix: each lefthook job does `. ./.lefthookrc && just <recipe>`; .lefthookrc repairs PATH via `brew shellenv` + pnpm dir, guarded so it no-ops off macOS.
- lefthook 2.1.9 does NOT honor the `rc:` config key or `LEFTHOOK_RC` env (verified: rc never sourced). Source the rc explicitly inside each `run:` instead.
- Reproduce a GUI-PATH hook failure locally: `env -i HOME="$HOME" PATH=/usr/bin:/bin sh -c "cd <repo> && <lefthook-bin> run pre-commit"`.
