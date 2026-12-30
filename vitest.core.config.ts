import { defineConfig } from "vitest/config";
import path from "path";

// Tests of the clinical core (src/core) against the oracle goldens (tests/golden).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    environment: "node",
    include: ["src/core/**/*.test.ts", "src/scheduler/**/*.test.ts"],
    setupFiles: ["./tests/core-setup.ts"],
    testTimeout: 120000,
  },
});
