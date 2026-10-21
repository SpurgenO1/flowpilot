import { defineConfig } from "tsup";

/* Built to dist/ as ESM (web) and CJS (NestJS API), with type declarations for both. */
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
});
