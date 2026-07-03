# hermes-browser-wallet

An MCP server that makes browser automation **and** Web3 wallet interaction
first-class capabilities for a [Hermes](https://github.com/) agent (or any MCP
host). It runs a persistent [Playwright](https://playwright.dev) browser the
agent drives across turns, and injects an EVM wallet into pages so the agent can
connect to live dApps and approve transactions — letting Hermes act as the
wallet (like MetaMask) for headless dApp testing, with every connect/sign/send
gated behind an explicit approval queue.

## What it provides

A persistent browser session exposed as **19 `browser_*` tools** and an injected
wallet exposed as **7 `wallet_*` tools** (full catalog below). The wallet appears
in a dApp's "Connect Wallet" dialog as **"Hermes Wallet"** via EIP-6963, and is
engine-agnostic (Chromium and Firefox; WebKit best-effort).

## Install for Hermes

This package lives in the **uv1000** monorepo as `@exp-hermes-browser-wallet/core`.

| Need               | Why                                                                           |
| ------------------ | ----------------------------------------------------------------------------- |
| Hermes             | the MCP host that launches + drives the server                                |
| Node ≥ 22.5 + pnpm | runs the build and the server                                                 |
| Playwright browser | `playwright install chromium` (and/or `firefox`) — no browser MCP avoids this |
| Foundry / `anvil`  | only for a local chain; testnets/mainnet use `WALLET_RPC_URL` instead         |

Build it once to a self-contained `dist/server.mjs` that runs under plain `node`:

```sh
pnpm install
pnpm --filter '@exp-hermes-browser-wallet/*' run build   # -> dist/server.mjs (executable)
pnpm exec playwright install chromium                     # one-time; required
```

Register it with the **`hermes mcp` CLI** (the `--args` flag must be **last**; registration prompts
`Enable all 26 tools? Y`):

```sh
hermes mcp add hermes-browser-wallet \
  --command node \
  --env BROWSER_ENGINE=chromium BROWSER_HEADLESS=false WALLET_DEFAULT_CHAIN=foundry \
  --args "$(pwd)/dist/server.mjs"

hermes mcp test hermes-browser-wallet   # connect + list tools (health check)
```

The `hermes mcp` family: `add` (register), `list` (servers + enabled tools), `test` (connect health
check), `configure` (toggle exposed tools), `rm` (remove).

**Or register declaratively** by pointing Hermes `config.yaml` at the built server:

```yaml
mcp_servers:
  hermes-browser-wallet:
    command: node
    args:
      - /ABS/PATH/experiments/hermes-browser-wallet/core/dist/server.mjs
    env:
      BROWSER_ENGINE: chromium
      BROWSER_HEADLESS: "true" # "false" to watch the browser while building
      WALLET_DEFAULT_CHAIN: sepolia # or foundry (local anvil) / mainnet
      # WALLET_RPC_URL: https://eth-sepolia.g.alchemy.com/v2/KEY  # your node, for testnet/mainnet
    timeout: 120
```

**After you change the code:** re-run the build (Hermes points at `dist/server.mjs`), then start a
**fresh** Hermes session so it re-launches the server. Env vars are fixed at registration time via
`--env` — re-run `hermes mcp add` to change them.

**Dev alternative (no build):** point `command: node, args: ["--import=tsx",
".../src/server.ts"]` to run the raw TypeScript through `tsx`.

**Future `npx`:** the package is publish-ready (`publishConfig` redirects `bin`/
`exports` to `dist/`; `pnpm publish` resolves the `catalog:`/`workspace:*` specifiers).
Once published it can be run with `command: npx, args: ["-y", "<published-name>"]`
— no checkout needed.

## Why this exists

Testing Web3 dApps headlessly is painful: installing MetaMask in a headless
browser is complex, wallet popups aren't headless-friendly, and mocking responses
doesn't exercise real signing. Here the agent **is** the wallet — real EIP-1193/
EIP-6963 provider, real `viem` signing, explicit approval control through tools,
driven by the same Playwright session.

## Worked example: testing a wallet dApp with Hermes

Drive your own dApp (here, a local dev server) against a local
[anvil](https://book.getfoundry.sh) node. Fully reproducible, no funded keys.

```sh
anvil            # local node on :8545 — chainId 31337 = the "foundry" chain
pnpm dev         # your dApp, e.g. http://localhost:3000
```

Configure Hermes with `WALLET_DEFAULT_CHAIN: foundry` (and `BROWSER_HEADLESS:
"false"` to watch). Then prompt the agent:

> "Enable the wallet on the foundry chain and import test key `0xac09…ff80`, then
> open my dApp at http://localhost:3000, connect the wallet, and sign the login
> message. Approve the wallet prompts."

Hermes maps that to tool calls:

```text
wallet_enable    {chain:"foundry"}           # inject "Hermes Wallet" BEFORE the page loads (EIP-6963)
wallet_import    {privateKey:"0xac09…ff80"}  # an anvil dev key — memory only
browser_navigate {url:"http://localhost:3000"}  # provider announces on load
browser_snapshot {}                          # locate the "Connect Wallet" button ref
browser_click    {ref:"e12"}                 # click Connect → dApp shows "Hermes Wallet"
wallet_pending   {}                          # → requestId for eth_requestAccounts
wallet_approve   {requestId:"…"}             # connection resolves; dApp gets the address
# sign / send the same way: click → wallet_pending → wallet_approve
```

> **Order matters:** call `wallet_enable` **before** `browser_navigate`. The provider
> is injected with Playwright's `addInitScript`, which only runs on the _next_ page
> load — a page already open won't see "Hermes Wallet"
> (`connectError: no provider discovered`). If you enabled late, just
> `browser_navigate` again to reload.

**The only requirement on your dApp:** it must support **EIP-6963** discovery —
which wagmi, RainbowKit, Web3Modal/Reown, and ConnectKit all do by default, so
"Hermes Wallet" shows up in the connect modal with no dApp code changes. (A dApp
that only reads the legacy `window.ethereum` is the one case needing a tweak.)

**Verify:** `wallet_status {}` shows the connected address + chain; an approved
`eth_sendTransaction` returns a tx hash that anvil mines.

> A reproducible version of this exact flow runs in CI against the bundled
> `test/fixtures/dapp.html` — see [Verification](#verification).

### Approvals: two layers

Two distinct approval gates apply, do not confuse them:

- **Hermes `approvals.mode: manual`** — Hermes asks **you** before it makes each MCP tool call.
- **`wallet_approve`** — the **agent** approving the dApp's request (connect/sign/send) inside the wallet.

For a scripted, hands-off run use one-shot mode: `hermes -z "<prompt>" --yolo` auto-approves the tool
calls (the agent still goes through `wallet_pending` → `wallet_approve` for the dApp requests).

## Testing your own dApp with a Hermes agent

The flow above generalizes to any dApp. Point the agent at your app (localhost,
staging, or a deployed URL) and it drives the same tools — no dApp code changes.

1. **Run your dApp and pick a chain.** Local dev against anvil →
   `WALLET_DEFAULT_CHAIN=foundry`. A testnet → `WALLET_DEFAULT_CHAIN=sepolia` +
   `WALLET_RPC_URL=<your node>` and import a funded test key.
2. **The agent's tool sequence** (it finds elements by ref from a snapshot, so this
   works regardless of your markup). Enable **before** navigating — the provider
   injects on the next page load:
   ```text
   wallet_enable    {chain:"…"}        # injects "Hermes Wallet" (EIP-6963) before load
   wallet_import    {privateKey:"0x…"} # in memory only
   browser_navigate {url:"<your dApp>"}
   browser_snapshot {}                 # agent locates the Connect button ref
   browser_click    {ref:"…"}          # Connect → pick "Hermes Wallet"
   wallet_pending   {}  →  wallet_approve {requestId:"…"}   # connection
   # then sign / send: browser_click → wallet_pending → wallet_approve
   ```
3. **Your dApp just needs EIP-6963** (wagmi / RainbowKit / Web3Modal-Reown /
   ConnectKit do this by default) — "Hermes Wallet" then appears automatically.

**Signatures that work:** `personal_sign` **and `eth_signTypedData_v4` (EIP-712)**,
so **SIWE** sign-in, **Permit2** swap permits, **Seaport / NFT** orders, **Safe**,
and DAO votes all complete — not just plain message signing. Transactions go
through `wallet_approve` on `eth_sendTransaction`.

**Automation / CI:** against your own dApp (no bot-wall) this whole flow is
**headless and CI-able** — `test/hermes-e2e.test.ts` is the proven template
(it drives connect → `personal_sign` → `eth_signTypedData_v4` → `eth_sendTransaction`
entirely through MCP tool calls against anvil), and `scripts/hermes-dapp-demo.ts`
is a readable, narrated version of the tool sequence to adapt.

### A real third-party dApp: Uniswap on Sepolia

The same tools drive a live site, with caveats. `app.uniswap.org` supports Sepolia
and discovers "Hermes Wallet" via EIP-6963. Set `WALLET_DEFAULT_CHAIN=sepolia`,
`WALLET_RPC_URL=<your node>`, and use a disposable funded Sepolia key. Then:
`wallet_enable` and `wallet_import` first, then
`browser_navigate https://app.uniswap.org/swap?chain=sepolia`, snapshot, Connect,
approve, (sign if it prompts SIWE), and send a small amount via Uniswap's **Send**
tab — `wallet_approve` the `eth_sendTransaction`. Caveats:

- **Run headed** (`BROWSER_HEADLESS=false`): Cloudflare blocks _headless_ automation
  on production sites. Headed on a normal machine is fine; this is not CI-able.
- **Re-`browser_snapshot`** before each click — the connect modal's refs are not
  stable across renders.
- A **send spends real SepoliaETH** (gas + value) — use a throwaway key.
- A full token **swap** additionally needs an input token, an ERC-20 approve, and a
  **Permit2 `eth_signTypedData_v4`** signature (now supported) — beyond this note.

## Networks: anvil, testnets, mainnet

The chain comes from `wallet_enable {chain}` (or `WALLET_DEFAULT_CHAIN`); the RPC
endpoint comes from `WALLET_RPC_URL`, falling back to the chain's public default.

| Target                     | Config                                                        | Notes                                                                                                             |
| -------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Local anvil**            | `WALLET_DEFAULT_CHAIN=foundry`                                | `foundry` (31337) defaults to `http://127.0.0.1:8545`. Works out of the box; custom port/host → `WALLET_RPC_URL`. |
| **Testnet** (e.g. Sepolia) | `WALLET_DEFAULT_CHAIN=sepolia` + `WALLET_RPC_URL=<your node>` | Connect + sign work on the public default RPC; reliable sends want your own node. Import a funded testnet key.    |
| **Mainnet**                | `WALLET_DEFAULT_CHAIN=mainnet` + `WALLET_RPC_URL=<your node>` | Real funds — use a dedicated key and treat every `wallet_approve` as a real signature.                            |

Supported chain names: `mainnet`, `sepolia`, `polygon`, `optimism`, `arbitrum`,
`base`, `foundry`.

## Recommended workflow

**Browser:** `browser_navigate` → `browser_snapshot` (returns stable refs) →
`browser_click` / `browser_type` using those refs → `browser_wait_for` →
`browser_console` / `browser_network` when debugging → `browser_screenshot` for a
file artifact → `browser_video_start` / `browser_video_stop` around a flow for a
replay → `browser_run_summary` to bundle screenshot + video + diagnostics into one
markdown artifact.

**Wallet:** `wallet_enable` → `wallet_import` (or `wallet_generate`) → navigate to
the dApp → `browser_click` the connect button → `wallet_pending` to read the
`requestId` → `wallet_approve` (or `wallet_reject`). Repeat for each sign/send.

## Environment variables

| Variable                          | Default           | Purpose                                                                |
| --------------------------------- | ----------------- | ---------------------------------------------------------------------- |
| `BROWSER_ENGINE`                  | `chromium`        | Browser engine: `chromium`, `firefox`, or `webkit`.                    |
| `BROWSER_HEADLESS`                | `true`            | Run headless (`true`/`1`) or headed (`false`/`0`).                     |
| `BROWSER_OUTPUT_DIR`              | `.hermes/browser` | Directory for screenshots, videos, and run summaries.                  |
| `BROWSER_VIEWPORT`                | `1440x960`        | Page viewport size (`WIDTHxHEIGHT`).                                   |
| `BROWSER_RECORD_VIDEO`            | `false`           | Record video for every session by default.                             |
| `BROWSER_VIDEO_SIZE`              | `1440x960`        | Recorded video frame size (`WIDTHxHEIGHT`).                            |
| `BROWSER_RETENTION_MAX_ARTIFACTS` | `50`              | Max artifacts kept before pruning.                                     |
| `BROWSER_RETENTION_MAX_BYTES`     | `512MiB`          | Max total artifact bytes before pruning.                               |
| `BROWSER_RETENTION_MAX_DAYS`      | `7`               | Max artifact age (days) before pruning.                                |
| `BROWSER_TIMEOUT_ACTION`          | `5000`            | Per-action timeout (ms).                                               |
| `BROWSER_TIMEOUT_NAVIGATION`      | `30000`           | Navigation timeout (ms).                                               |
| `BROWSER_STORAGE_STATE`           | (none)            | Path to a Playwright storage-state file (cookies/localStorage).        |
| `WALLET_DEFAULT_CHAIN`            | `mainnet`         | Default chain when `wallet_enable` is called without one.              |
| `WALLET_RPC_URL`                  | (chain default)   | RPC endpoint for the wallet's chain. Override the public default node. |
| `WORKSPACE_DIR`                   | `process.cwd()`   | Base dir for resolving relative output paths.                          |

## Tools

### Browser (`browser_*`)

| Tool                   | Description                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `browser_navigate`     | Open a URL in the headless browser and wait for the page to settle.                        |
| `browser_snapshot`     | Capture an ARIA snapshot of the page plus stable refs for visible interactive elements.    |
| `browser_click`        | Click an element. Prefer an exact ref from the latest snapshot; selector is a fallback.    |
| `browser_type`         | Type text into an element. Prefer a snapshot ref; selector is a fallback.                  |
| `browser_press_key`    | Press a keyboard key in the current page.                                                  |
| `browser_wait_for`     | Wait for time, selector visibility, text appearance, or text disappearance.                |
| `browser_evaluate`     | Run a JavaScript function on the page or on a specific element.                            |
| `browser_console`      | Read console messages from the current page.                                               |
| `browser_network`      | Read network requests captured for the current page.                                       |
| `browser_screenshot`   | Save a screenshot of the page or a specific element to the output directory.               |
| `browser_video_start`  | Enable video recording for the current session (recreates context for a clean start).      |
| `browser_video_stop`   | Stop video recording, finalize video artifacts, and return their paths.                    |
| `browser_video_status` | Report whether recording is active and list saved videos.                                  |
| `browser_run_summary`  | Consolidated run summary: optional screenshot/video, diagnostics, and a markdown artifact. |
| `browser_tabs`         | List, create, select, or close tabs in the current session.                                |
| `browser_close`        | Close the current tab, or the whole session if no tabs remain.                             |
| `browser_status`       | Report current browser status (engine, tabs, current URL, recording state).                |
| `browser_reset`        | Reset (close and reopen) the browser session.                                              |
| `browser_clean`        | Prune old browser artifacts according to retention settings.                               |

### Wallet (`wallet_*`)

| Tool              | Description                                                                          |
| ----------------- | ------------------------------------------------------------------------------------ |
| `wallet_enable`   | Enable the injected "Hermes Wallet" in the current page so dApps can connect to it.  |
| `wallet_import`   | Import a private key (held in memory for this session only).                         |
| `wallet_generate` | Generate a new random test wallet (testnet use only).                                |
| `wallet_status`   | Get wallet status: address, chain, and pending approvals.                            |
| `wallet_pending`  | List pending wallet approval requests (each with the `requestId` to approve/reject). |
| `wallet_approve`  | Approve a pending request (connection, transaction, or signing).                     |
| `wallet_reject`   | Reject a pending request.                                                            |

## Runtime behavior

- Headless and Chromium by default.
- A single persistent browser session is lazily created on first tool call and
  lives for the process lifetime; `browser_reset` recreates it.
- `browser_snapshot` returns stable element refs (`e1`, `e2`, …) for use with
  `browser_click` / `browser_type`; refs are meant to be used soon after the
  snapshot — page changes can invalidate them.
- Private keys imported via `wallet_import` are held **in memory only** and wiped
  on shutdown. Each origin must be approved separately.
- The approval queue uses a deferred-promise: the dApp's `request(...)` stays
  pending until `wallet_approve`/`wallet_reject`; failures reject the dApp promise
  gracefully and surface as `isError` rather than crashing the session.
- Output goes to stderr only — **stdout is reserved for the MCP transport.**

## Retention and cleanup

Artifacts (screenshots, videos, run summaries) are written to
`BROWSER_OUTPUT_DIR` (default `.hermes/browser`). The server prunes old files
using `BROWSER_RETENTION_MAX_ARTIFACTS` / `_MAX_BYTES` / `_MAX_DAYS`; `browser_clean`
forces a prune immediately.

## Run summaries

`browser_run_summary` is an end-of-run packaging tool: it can capture a final
screenshot, finalize active video recording, include console + network output and
a fresh snapshot, write a markdown summary artifact, and return the key artifact
paths in one compact result. Use it when you want a single evidence block for a
browser run.

## Verification

```sh
# fast, no browser/anvil (also part of `just check`)
just exp hermes-browser-wallet test

# browser + wallet end-to-end (needs Playwright browsers + Foundry/anvil)
pnpm exec playwright install chromium firefox
TEST_BROWSER=chromium pnpm --filter '@exp-hermes-browser-wallet/*' run test:e2e
```

**Quickstart against the bundled fixture (no dApp of your own).** Start a local chain and serve the
fixture, then drive it from a fresh `hermes chat` session:

```sh
anvil                                                       # local node on :8545 (the "foundry" chain)
( cd test/fixtures && python3 -m http.server 8899 --bind 127.0.0.1 )
```

Paste into Hermes:

```text
Use the hermes-browser-wallet MCP tools against local anvil. In order:
1. wallet_enable with chain "foundry"
2. wallet_import the key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
3. browser_navigate to http://127.0.0.1:8899/dapp.html
4. browser_click "#connect", then wallet_pending and wallet_approve (eth_requestAccounts)
5. browser_click "#sign", then wallet_pending and wallet_approve (personal_sign)
6. browser_click "#signTyped", then wallet_pending and wallet_approve (eth_signTypedData_v4)
7. browser_click "#send", then wallet_pending and wallet_approve (eth_sendTransaction)
8. browser_evaluate document.getElementById("out").dataset and report account, sig, typedSig, hash.
```

**Success:** a real `0x…` account, two signatures, a typed-data signature, and a 64-char tx hash mined
on anvil.

- `test/mcp-stdio.test.ts` — spawns the server over real stdio with the MCP SDK
  client (the exact Hermes contract) and exercises `tools/list` + `tools/call`.
- `test/hermes-e2e.test.ts` — drives connect / `personal_sign` / `eth_signTypedData_v4`
  / `eth_sendTransaction` **only through MCP tool calls** (`wallet_enable{chain:foundry}`
  → `wallet_import` → `browser_*` → `wallet_pending`/`wallet_approve`) against a spawned
  anvil, per engine. The typed-data step is verified with viem `verifyTypedData`. This is
  the Hermes path, proven end to end.
- `pnpm --filter '@exp-hermes-browser-wallet/*' run demo` — a narrated, **headful**
  run of the same flow you can watch (connect → approve → send on anvil).

## Troubleshooting

| Symptom                                     | Cause / fix                                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `connectError: no provider discovered`      | Navigated before enabling. Call `wallet_enable` first, or re-`browser_navigate` to reload.                             |
| Live site (e.g. Uniswap) won't load/connect | Cloudflare blocks **headless** automation on production sites. Run **headed** (`BROWSER_HEADLESS=false`); not CI-able. |
| `browser executable doesn't exist`          | `pnpm exec playwright install chromium` (or `firefox`).                                                                |
| Tools missing in a chat                     | Start a **new** Hermes session after `hermes mcp add` / after a rebuild.                                               |
| Hermes keeps asking to approve each tool    | Expected with `approvals.mode: manual`. Use `hermes -z … --yolo` for hands-off.                                        |
| Garbled output if you script the server     | **Never parse stdout** — it is the MCP channel. Logs go to stderr.                                                     |

## Known limitations

- Optimized for headless automation, not interactive desktop browsing.
- Snapshot refs are intended to be used soon after `browser_snapshot`.
- Video recording recreates the browser context to ensure clean recordings.
- Two preserved wallet quirks: `wallet_switchEthereumChain` does **not** emit a
  page-side `chainChanged` event; `wallet_requestPermissions` always returns
  `granted`.
- Real-dApp EIP-6963 discovery is standard but validated here against the bundled
  fixture; confirm against your specific dApp.
- The real wallet signs `eth_signTypedData_v4`; the test-only auto-approve mock
  (`vendor/wallet-mock`) does not — it is a connect/`personal_sign`/send fast-path.

## Attribution

The injected wallet is built on the approach pioneered by
[**wallet-mock**](https://github.com/johanneskares/wallet-mock) by Johannes
Kares (ISC license): an EIP-6963-announcing provider injected via Playwright's
`addInitScript`, bridging EIP-1193 requests into Node through `exposeFunction`,
with real [viem](https://viem.sh) signing. A verbatim copy is vendored at
`vendor/wallet-mock/` and used only by `test/wallet-mock.test.ts` as a
known-good baseline; the production provider (`src/wallet-provider.ts`) is a
rewrite that adds the approval queue, `eth_signTypedData_v4` (EIP-712) signing,
and per-origin connection approval. It is not part of the published bundle.
