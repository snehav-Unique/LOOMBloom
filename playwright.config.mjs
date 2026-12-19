import { defineConfig, devices } from "@playwright/test";

const port = 8137;
const baseURL = "http://localhost:" + port;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/demo-server.mjs",
  outputDir: ".loom-data/playwright-results",
  // The local role-switching demo uses one SQLite snapshot per server.
  workers: 1,
  use: {
    baseURL,
    launchOptions: { args: ["--mute-audio", "--disable-speech-api"] },
    channel: process.env.LOOM_E2E_CHANNEL || "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } }
  ]
});
