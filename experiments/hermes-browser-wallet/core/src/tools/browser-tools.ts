import { readFile, stat } from "node:fs/promises";
import { extname } from "node:path";
import { Type } from "@sinclair/typebox";
import type { ToolDef, ToolResult } from "./registry.js";
import type { ConsoleEntry } from "../types.js";

// Inline image blocks above this size are skipped (noted in text instead) to
// keep MCP responses within host content limits.
const MAX_INLINE_IMAGE_BYTES = 1024 * 1024;

// Read a screenshot file into an MCP image content block. Returns the block,
// or a note string explaining why it was skipped (too large / unreadable).
async function encodeScreenshot(
  path: string,
): Promise<{ image: NonNullable<ToolResult["images"]>[number] } | { note: string }> {
  const mimeType = extname(path).toLowerCase() === ".jpeg" ? "image/jpeg" : "image/png";
  try {
    const info = await stat(path);
    if (info.size > MAX_INLINE_IMAGE_BYTES) {
      return {
        note: `Inline image omitted: file is ${info.size} bytes (over ${MAX_INLINE_IMAGE_BYTES} byte limit).`,
      };
    }
    const data = (await readFile(path)).toString("base64");
    return { image: { data, mimeType } };
  } catch (e) {
    return {
      note: `Inline image omitted: could not read ${path} (${e instanceof Error ? e.message : String(e)}).`,
    };
  }
}

export const browserTools: ToolDef[] = [
  {
    name: "browser_navigate",
    description: "Open a URL in the headless browser and wait for the page to settle.",
    inputSchema: Type.Object({ url: Type.String({ description: "The URL to open." }) }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.navigate(args.url);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_snapshot",
    description:
      "Capture an ARIA-oriented snapshot of the current page plus stable refs for visible interactive elements.",
    inputSchema: Type.Object({
      selector: Type.Optional(
        Type.String({ description: "Optional CSS selector to scope the snapshot." }),
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.snapshot(args.selector);
      const structured: Record<string, unknown> = { refs: r.refs, aria: r.aria };
      if (r.fullPath) structured.fullPath = r.fullPath;
      return { text: r.text, structured };
    },
  },
  {
    name: "browser_click",
    description:
      "Click an element on the current page. Prefer an exact ref from the latest browser_snapshot. Use selector only as a fallback.",
    inputSchema: Type.Object({
      ref: Type.Optional(
        Type.String({
          description: "Stable element ref from the latest browser_snapshot. Prefer this.",
        }),
      ),
      selector: Type.Optional(
        Type.String({ description: "CSS selector only when no usable ref is available." }),
      ),
      doubleClick: Type.Optional(
        Type.Boolean({ description: "Double click instead of single click." }),
      ),
      button: Type.Optional(Type.String({ description: "Mouse button: left, right, or middle." })),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const button = args.button === "right" || args.button === "middle" ? args.button : "left";
      const clickParams: {
        ref?: string;
        selector?: string;
        doubleClick?: boolean;
        button?: "left" | "right" | "middle";
      } = { button };
      if (args.ref) clickParams.ref = args.ref;
      if (args.selector) clickParams.selector = args.selector;
      if (args.doubleClick !== undefined) clickParams.doubleClick = args.doubleClick;
      const r = await session.click(clickParams);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_type",
    description:
      "Type text into an element on the current page. Prefer an exact ref from the latest browser_snapshot. Use selector only as a fallback.",
    inputSchema: Type.Object({
      ref: Type.Optional(
        Type.String({
          description: "Stable element ref from the latest browser_snapshot. Prefer this.",
        }),
      ),
      selector: Type.Optional(
        Type.String({ description: "CSS selector only when no usable ref is available." }),
      ),
      text: Type.String({ description: "The text to enter." }),
      submit: Type.Optional(Type.Boolean({ description: "Press Enter after typing." })),
      slowly: Type.Optional(
        Type.Boolean({ description: "Type with a small delay between characters." }),
      ),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.type(args);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_press_key",
    description: "Press a keyboard key in the current page.",
    inputSchema: Type.Object({
      key: Type.String({ description: "The key to press, e.g. Enter or ArrowDown." }),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.pressKey(args.key);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_wait_for",
    description: "Wait for time, selector visibility, text appearance, or text disappearance.",
    inputSchema: Type.Object({
      timeMs: Type.Optional(
        Type.Number({
          description: "Milliseconds to wait (max 60000).",
          minimum: 0,
          maximum: 60000,
        }),
      ),
      selector: Type.Optional(
        Type.String({ description: "CSS selector to wait to become visible." }),
      ),
      text: Type.Optional(Type.String({ description: "Visible text to wait for." })),
      textGone: Type.Optional(Type.String({ description: "Visible text to wait to disappear." })),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.waitFor(args);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_evaluate",
    description: "Run a JavaScript function on the current page or on a specific element.",
    inputSchema: Type.Object({
      function: Type.String({
        description: "A JavaScript function string, e.g. () => document.title",
      }),
      ref: Type.Optional(Type.String({ description: "Stable element ref from browser_snapshot." })),
      selector: Type.Optional(
        Type.String({ description: "CSS selector when no ref is available." }),
      ),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.evaluate(args);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_console",
    description: "Read console messages from the current page.",
    inputSchema: Type.Object({
      level: Type.Optional(
        Type.String({ description: "Minimum level: debug, info, warning, or error." }),
      ),
      all: Type.Optional(
        Type.Boolean({
          description: "Include messages from previous navigations in the current tab.",
        }),
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const level: ConsoleEntry["level"] =
        args.level === "debug" || args.level === "warning" || args.level === "error"
          ? args.level
          : "info";
      const r = await session.consoleMessages(level, args.all ?? false);
      const structured: Record<string, unknown> = r.details ?? {};
      if (r.fullPath) structured.fullPath = r.fullPath;
      return { text: r.text, structured };
    },
  },
  {
    name: "browser_network",
    description: "Read network requests captured for the current page.",
    inputSchema: Type.Object({
      includeStatic: Type.Optional(
        Type.Boolean({ description: "Include images, stylesheets, and fonts." }),
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.networkRequests(args.includeStatic ?? false);
      const structured: Record<string, unknown> = r.details ?? {};
      if (r.fullPath) structured.fullPath = r.fullPath;
      return { text: r.text, structured };
    },
  },
  {
    name: "browser_screenshot",
    description:
      "Save a screenshot of the current page or a specific element to the browser output directory.",
    inputSchema: Type.Object({
      filename: Type.Optional(
        Type.String({ description: "Optional filename within the browser output directory." }),
      ),
      fullPage: Type.Optional(Type.Boolean({ description: "Capture the full scrollable page." })),
      selector: Type.Optional(
        Type.String({ description: "Optional CSS selector for an element screenshot." }),
      ),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.screenshot(args);
      const result: ToolResult = { text: r.text, structured: r.details ?? {} };
      const path = r.details?.path;
      if (typeof path === "string") {
        const encoded = await encodeScreenshot(path);
        if ("image" in encoded) result.images = [encoded.image];
        else result.text = `${result.text}\n\n${encoded.note}`;
      }
      return result;
    },
  },
  {
    name: "browser_video_start",
    description:
      "Enable video recording for the current browser session. This recreates the browser context so recording starts cleanly.",
    inputSchema: Type.Object({}),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    handler: async (_args, deps) => {
      const session = await deps.getSession();
      const r = await session.startVideoRecording();
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_video_stop",
    description: "Stop browser video recording, finalize video artifacts, and return their paths.",
    inputSchema: Type.Object({}),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (_args, deps) => {
      const session = await deps.getSession();
      const r = await session.stopVideoRecording();
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_video_status",
    description: "Report whether browser video recording is active and list saved videos.",
    inputSchema: Type.Object({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (_args, deps) => {
      const session = await deps.getSession();
      const r = session.getVideoStatus();
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_run_summary",
    description:
      "Capture a consolidated browser run summary with optional screenshot, optional finalized video, diagnostics, and a markdown artifact.",
    inputSchema: Type.Object({
      captureScreenshot: Type.Optional(
        Type.Boolean({ description: "Capture a final screenshot before writing the summary." }),
      ),
      screenshotFullPage: Type.Optional(
        Type.Boolean({ description: "When capturing a screenshot, capture the full page." }),
      ),
      finalizeVideo: Type.Optional(
        Type.Boolean({
          description: "If video recording is active, stop it and finalize saved videos.",
        }),
      ),
      includeConsole: Type.Optional(
        Type.Boolean({ description: "Include console output in the summary." }),
      ),
      includeNetwork: Type.Optional(
        Type.Boolean({ description: "Include network output in the summary." }),
      ),
      includeSnapshot: Type.Optional(
        Type.Boolean({ description: "Include a fresh browser snapshot in the summary." }),
      ),
      filenamePrefix: Type.Optional(
        Type.String({ description: "Filename prefix for the summary artifact files." }),
      ),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.runSummary(args);
      const structured: Record<string, unknown> = r.details ?? {};
      if (r.fullPath) structured.fullPath = r.fullPath;
      const result: ToolResult = { text: r.text, structured };
      const screenshotPath = r.details?.screenshotPath;
      if (typeof screenshotPath === "string") {
        const encoded = await encodeScreenshot(screenshotPath);
        if ("image" in encoded) result.images = [encoded.image];
        else result.text = `${result.text}\n\n${encoded.note}`;
      }
      return result;
    },
  },
  {
    name: "browser_tabs",
    description: "List, create, select, or close tabs in the current browser session.",
    inputSchema: Type.Object({
      action: Type.String({ description: "One of: list, new, select, close." }),
      index: Type.Optional(Type.Number({ description: "Tab index for select or close." })),
      url: Type.Optional(Type.String({ description: "Optional URL for the new tab action." })),
    }),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (args, deps) => {
      const session = await deps.getSession();
      const r = await session.tabs(args.action, args.index, args.url);
      return { text: r.text, structured: r.details ?? {} };
    },
  },
  {
    name: "browser_close",
    description: "Close the current tab, or the whole browser session if no tabs remain.",
    inputSchema: Type.Object({}),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (_args, deps) => {
      const session = await deps.getSession();
      const r = await session.closeCurrentPage();
      return { text: r.text, structured: r.details ?? {} };
    },
  },

  // Folded-in commands (were pi slash commands):
  {
    name: "browser_status",
    description: "Report current browser status (engine, tabs, current URL, recording state).",
    inputSchema: Type.Object({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: async (_args, deps) => ({ text: deps.statusText() }),
  },
  {
    name: "browser_reset",
    description: "Reset (close and reopen) the browser session.",
    inputSchema: Type.Object({}),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (_args, deps) => {
      await deps.resetSession("manual reset");
      return { text: "Browser reset." };
    },
  },
  {
    name: "browser_clean",
    description: "Prune old browser artifacts according to retention settings.",
    inputSchema: Type.Object({}),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (_args, deps) => ({ text: await deps.cleanSession() }),
  },
];
