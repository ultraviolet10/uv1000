# List available recipes
default:
    @just --list

# --- Quality gates ---

# Run every gate: typecheck, lint, format check, tests
check: typecheck lint fmt-check test

# Typecheck every workspace package (tsc --noEmit)
typecheck:
    pnpm -r run typecheck

# Lint the whole repo with oxlint
lint:
    npx oxlint

# Lint and apply auto-fixes
lint-fix:
    npx oxlint --fix

# Format the whole repo in place with oxfmt
fmt:
    npx oxfmt .

# Check formatting without writing anything
fmt-check:
    npx oxfmt --check .

# Run every workspace package's tests
test:
    pnpm -r run test

# --- Per-package tests ---

# Run the api test suite
api-test:
    pnpm --filter api run test

# Run the web test suite
web-test:
    pnpm --filter web run test

# Run the worker test suite
worker-test:
    pnpm --filter worker run test

# Run the @repo/http test suite
http-test:
    pnpm --filter @repo/http run test

# Run the @repo/db test suite
db-test:
    pnpm --filter @repo/db run test

# Run the @repo/env test suite
env-test:
    pnpm --filter @repo/env run test

# Run the @repo/log test suite
log-test:
    pnpm --filter @repo/log run test

# --- Experiments ---

# Run any package script across one experiment's workspaces, e.g. `just exp lifi-checkout test`
exp name +args:
    pnpm --filter '@exp-{{name}}/*' run {{args}}

# Typecheck + test one experiment in isolation
exp-check name:
    pnpm --filter '@exp-{{name}}/*' run typecheck
    pnpm --filter '@exp-{{name}}/*' run test

# Build one experiment's publishable workspaces (those with a build script)
exp-build name:
    pnpm --filter '@exp-{{name}}/*' run build

# Passthrough to the hip4 Python experiment (uv island), e.g. `just hip4 test`.
# Python experiments don't fit the pnpm `exp` recipe; they carry their own Justfile.
hip4 +args:
    just --justfile experiments/hip4/Justfile --working-directory experiments/hip4 {{args}}

# --- Apps ---

# Run the api with auto-reload on source changes
api-dev:
    node --env-file=.env.api --import=tsx --watch-path=apps/api/src apps/api/src/main.ts

# Run the api once (production-style, no watcher)
api-start:
    node --env-file=.env.api --import=tsx apps/api/src/main.ts

# Run the worker with auto-reload (continuous tick loop)
worker-dev:
    node --env-file=.env.worker --import=tsx --watch-path=apps/worker/src apps/worker/src/main.ts

# Run the worker continuously (production-style, no watcher)
worker-start:
    node --env-file=.env.worker --import=tsx apps/worker/src/main.ts

# Run a single worker tick and exit (for external cron)
worker-once:
    node --env-file=.env.worker --import=tsx apps/worker/src/main.ts --once

# Run pending worker migrations (idempotent)
worker-migrate:
    node --env-file=.env.worker --import=tsx apps/worker/src/db/migrate.ts

# Run the web dev server (Vite, proxies /api to the api app)
web-dev:
    pnpm --filter web run dev

# Bundle the web app for deployment
web-build:
    pnpm --filter web exec vite build

# Run api + web concurrently
dev:
    #!/usr/bin/env bash
    set -euo pipefail
    trap 'kill 0' EXIT
    just api-dev &
    just web-dev &
    wait

# --- Database ---

# Run pending api migrations (idempotent)
db-migrate:
    node --env-file=.env.api --import=tsx apps/api/src/db/migrate.ts
