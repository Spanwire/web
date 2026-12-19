import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.E2E_PORT ?? "3100";

// The e2e tests run against the hub and the built UI on a fresh database (e2e/server.mjs); a fake station speaks the wire over HTTP.
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  // A page shows its frame first and its data when the hub answers, slower in CI with the V8 coverage E2E_COVERAGE_DIR records.
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "list" : "line",
  use: { baseURL: `http://localhost:${PORT}`, locale: "en-US" },
  // Desktop Chrome runs every spec; a phone, in WebKit as on an iPhone, runs the *.phone.spec.ts (ADRs 0056 and 0059); desktop WebKit, the
  // engine of Spanwire's app on macOS, runs the *.webkit.spec.ts.
  projects: [
    // With coverage, Chromium keeps a page in its renderer across a navigation: RenderDocument starts each document afresh, and the coverage of
    // the scripts the page ran (e2e/fixtures.ts) went with it.
    {
      name: "desktop",
      testIgnore: /\.(phone|webkit)\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], launchOptions: { args: process.env.E2E_COVERAGE_DIR ? ["--disable-features=RenderDocument"] : [] } },
    },
    { name: "phone", testMatch: /\.phone\.spec\.ts$/, use: { ...devices["iPhone 13"] } },
    { name: "desktop-webkit", testMatch: /\.webkit\.spec\.ts$/, use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "node e2e/server.mjs",
    url: `http://localhost:${PORT}/sign-in`,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: "pipe",
    // Without it the server is killed, and the hub never writes the V8 coverage E2E_COVERAGE_DIR asks for (e2e/server.mjs); it takes a
    // while to write it, with its source maps.
    gracefulShutdown: { signal: "SIGINT", timeout: 120_000 },
  },
});
