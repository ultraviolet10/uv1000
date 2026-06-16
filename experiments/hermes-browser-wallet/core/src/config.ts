import {
  normalizeBrowserName,
  parseViewport,
  parsePositiveInt,
  parsePositiveBytes,
  resolveOutputDir,
} from "./utils.js";
import type { BrowserLaunchConfig } from "./types.js";

const DEFAULT_VIEWPORT = { width: 1440, height: 960 };
const DEFAULT_ACTION_TIMEOUT_MS = 5_000;
const DEFAULT_NAVIGATION_TIMEOUT_MS = 30_000;
const DEFAULT_RETENTION_MAX_ARTIFACTS = 50;
const DEFAULT_RETENTION_MAX_BYTES = 512 * 1024 * 1024;
const DEFAULT_RETENTION_MAX_DAYS = 7;

function envBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return fallback;
}

export interface ServerConfig {
  browser: BrowserLaunchConfig;
  walletDefaultChain: string;
  walletRpcUrl?: string;
}

/** Build configuration from environment variables (replaces pi.getFlag). */
export function getConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const cwd = env.WORKSPACE_DIR && env.WORKSPACE_DIR.length > 0 ? env.WORKSPACE_DIR : process.cwd();
  const browser: BrowserLaunchConfig = {
    cwd,
    browserName: normalizeBrowserName(env.BROWSER_ENGINE),
    headless: envBool(env.BROWSER_HEADLESS, true),
    isolated: true,
    outputDir: resolveOutputDir(cwd, env.BROWSER_OUTPUT_DIR ?? ".hermes/browser"),
    viewport: parseViewport(env.BROWSER_VIEWPORT, DEFAULT_VIEWPORT),
    videoSize: parseViewport(env.BROWSER_VIDEO_SIZE, DEFAULT_VIEWPORT),
    recordVideo: envBool(env.BROWSER_RECORD_VIDEO, false),
    retention: {
      maxArtifacts: parsePositiveInt(
        env.BROWSER_RETENTION_MAX_ARTIFACTS,
        DEFAULT_RETENTION_MAX_ARTIFACTS,
      ),
      maxBytes: parsePositiveBytes(env.BROWSER_RETENTION_MAX_BYTES, DEFAULT_RETENTION_MAX_BYTES),
      maxAgeDays: parsePositiveInt(env.BROWSER_RETENTION_MAX_DAYS, DEFAULT_RETENTION_MAX_DAYS),
    },
    actionTimeoutMs: parsePositiveInt(env.BROWSER_TIMEOUT_ACTION, DEFAULT_ACTION_TIMEOUT_MS),
    navigationTimeoutMs: parsePositiveInt(
      env.BROWSER_TIMEOUT_NAVIGATION,
      DEFAULT_NAVIGATION_TIMEOUT_MS,
    ),
  };
  const storageStatePath =
    env.BROWSER_STORAGE_STATE && env.BROWSER_STORAGE_STATE.length > 0
      ? env.BROWSER_STORAGE_STATE
      : undefined;
  if (storageStatePath) browser.storageStatePath = storageStatePath;
  const config: ServerConfig = {
    browser,
    walletDefaultChain: env.WALLET_DEFAULT_CHAIN ?? "mainnet",
  };
  if (env.WALLET_RPC_URL && env.WALLET_RPC_URL.length > 0) config.walletRpcUrl = env.WALLET_RPC_URL;
  return config;
}
