import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The UI's unit tests: pages' hooks against a fake hub (tests/fake-hub.ts), components, the hub client and the station wire's fixtures.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    // `vitest run --coverage` (CI) writes coverage/unit/lcov.info; paths are relative to the repository root.
    coverage: {
      provider: "v8",
      reporter: ["lcovonly", "text-summary"],
      reportsDirectory: "coverage/unit",
      include: ["{app,client,components,lib}/**/*.{ts,tsx}", "public/sw.js"],
      exclude: ["**/*.test.ts"],
    },
  },
});
