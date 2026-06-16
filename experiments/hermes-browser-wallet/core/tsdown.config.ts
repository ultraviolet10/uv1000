import { defineConfig } from "tsdown";

// Builds the MCP server to a self-contained dist/server.js that runs under plain
// node (no tsx, no monorepo). Runtime deps (playwright, viem, @modelcontextprotocol/sdk,
// @sinclair/typebox, ajv) stay external and are resolved from package.json on the
// consumer side. The shebang in src/server.ts is preserved so dist/server.js is a
// directly executable bin. dist/ is gitignored + oxlint-ignored repo-wide.
export default defineConfig({
  entry: ["src/server.ts"],
  format: "esm",
  platform: "node",
  clean: true,
  dts: false,
});
