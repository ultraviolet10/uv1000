# Napkin

## Corrections

| Date       | Source | What Went Wrong                                                                                                                              | What To Do Instead                                    |
| ---------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 2026-06-12 | self   | Imported `Migrator`/`FileMigrationProvider`/`MigrationResult` from `"kysely"` — kysely 0.29 stubs them there with a KyselyTypeError          | Import migration APIs from `"kysely/migration"`       |
| 2026-06-12 | self   | Used `export {}` to make a stub file a module — oxlint unicorn flags empty export specifiers, and a comments-only file trips `no-empty-file` | Stub files need at least one real export with content |

## User Preferences

- (accumulate here as you learn them)

## Patterns That Work

- (approaches that succeeded)

## Patterns That Don't Work

- (approaches that failed and why)

## Domain Notes

- 2026-06-12: Fresh repo (uv1000) scaffolded via monorepo-scaffolder agent — pnpm zero-build monorepo (Just, oxlint/oxfmt, lefthook, Vitest, Kysely/SQLite, Hono API, Vite React web).
- oxfmt also formats Markdown (pads table columns) — run `just fmt` after editing .md files or pre-commit fmt-check fails.
- `node:sqlite` emits an ExperimentalWarning on every run — harmless noise, expected.
- CLAUDE.md is the canonical agent doc; README.md has the human playbooks (add app/package/migration/env var).
