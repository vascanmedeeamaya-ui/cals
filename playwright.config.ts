import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests on an emulated iPhone 15.
 * Run `npm run e2e:build` first (it builds two copies of the app):
 *   • port 3100: the normal build, with no Supabase keys ("setup not finished" mode)
 *   • port 3101: a build pointed at a fake Supabase that the tests answer themselves
 * Then `npm run test:e2e`.
 */
const iPhone = { ...devices["iPhone 15"], browserName: "chromium" as const };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: [["list"]],
  use: { trace: "off" },
  webServer: [
    {
      command: "npx next start -p 3100 -H 127.0.0.1",
      url: "http://127.0.0.1:3100/login",
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "npx next start -p 3101 -H 127.0.0.1",
      env: { KARORI_DIST_DIR: ".next-e2e-auth" },
      url: "http://127.0.0.1:3101/login",
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
  projects: [
    {
      name: "iphone",
      testMatch: /shell\.spec\.ts/,
      use: { ...iPhone, baseURL: "http://127.0.0.1:3100" },
    },
    {
      name: "iphone-food",
      testMatch: /(food|goals|body|gym|ai|offline|export)\.spec\.ts/,
      // Requests made from inside a service worker can't be faked by the tests, so block it here.
      use: { ...iPhone, baseURL: "http://127.0.0.1:3101", serviceWorkers: "block" },
    },
    {
      name: "iphone-auth",
      testMatch: /auth\.spec\.ts/,
      // Requests made from inside a service worker can't be faked by the tests, so block it here.
      use: { ...iPhone, baseURL: "http://127.0.0.1:3101", serviceWorkers: "block" },
    },
  ],
});
