import { defineConfig, devices } from "@playwright/test";

// The suite runs against the real API and web build on localhost, using the dev database.
// Build first: pnpm build (api) and pnpm --filter @atlinky/web build.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./global-setup.ts",
  globalTeardown: "./global-teardown.ts",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    // Uses the Google Chrome already installed on this machine, so no browser download is needed.
    channel: "chrome",
  },
  webServer: [
    {
      command: "node --env-file=../../.env ../api/dist/main.js",
      url: "http://localhost:4000/health",
      reuseExistingServer: true,
      cwd: __dirname,
      timeout: 60_000,
    },
    {
      command: "npx next start -p 3000",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      cwd: "../web",
      timeout: 60_000,
    },
  ],
});
