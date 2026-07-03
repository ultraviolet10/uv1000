import Ajv, { type ValidateFunction } from "ajv";
import type { TSchema } from "@sinclair/typebox";
import type { BrowserSession } from "../browser-session.js";
import type { WalletCore } from "../wallet-core.js";
import { browserTools } from "./browser-tools.js";
import { walletTools } from "./wallet-tools.js";

export interface ToolDeps {
  getSession: () => Promise<BrowserSession>;
  resetSession: (reason?: string) => Promise<void>;
  cleanSession: () => Promise<string>;
  statusText: () => string;
  wallet: WalletCore;
}

export interface ToolResult {
  text: string;
  structured?: Record<string, unknown>;
  images?: Array<{ data: string; mimeType: "image/png" | "image/jpeg" }>;
  isError?: boolean;
}

// MCP spec tool annotations (all hints, all optional).
export interface ToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: TSchema; // TypeBox object schema — also a valid JSON Schema for MCP inputSchema
  annotations?: ToolAnnotations;
  handler: (args: any, deps: ToolDeps) => Promise<ToolResult>;
}

const ajv = new Ajv({ allErrors: true, strict: false });

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDef>();
  private readonly validators = new Map<string, ValidateFunction>();

  constructor(defs: ToolDef[]) {
    for (const def of defs) {
      if (this.tools.has(def.name)) throw new Error(`Duplicate tool: ${def.name}`);
      this.tools.set(def.name, def);
      this.validators.set(def.name, ajv.compile(def.inputSchema));
    }
  }

  list(): Array<{
    name: string;
    description: string;
    inputSchema: unknown;
    annotations?: ToolAnnotations;
  }> {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      ...(t.annotations ? { annotations: t.annotations } : {}),
    }));
  }

  async call(name: string, args: unknown, deps: ToolDeps): Promise<ToolResult> {
    const def = this.tools.get(name);
    if (!def) return { text: `Unknown tool: ${name}`, isError: true };
    const validate = this.validators.get(name)!;
    const input = args ?? {};
    if (!validate(input)) {
      return {
        text: `Invalid arguments for ${name}: ${ajv.errorsText(validate.errors)}`,
        isError: true,
      };
    }
    try {
      return await def.handler(input, deps);
    } catch (e) {
      return {
        text: `${name} failed: ${e instanceof Error ? e.message : String(e)}`,
        isError: true,
      };
    }
  }
}

export function buildRegistry(): ToolRegistry {
  return new ToolRegistry([...browserTools, ...walletTools]);
}
