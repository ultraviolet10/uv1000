import { defineConfig } from "tsdown";

// Single repo-wide build tool for publishable experiment packages. Bundles ESM
// + emits .d.ts in one step, so the shared tsconfig keeps noEmit:true and
// in-repo dev stays zero-build. Peer deps (react, viem, ...) are externalized
// automatically. Output lands in dist/, which is gitignored + oxlint-ignored.
export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  dts: true,
  clean: true,
});
