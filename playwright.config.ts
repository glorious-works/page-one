import { defineConfig, devices } from "@playwright/test";
import app from "./app.json" with { type: "json" };

const PORT = 3221;
const baseURL = `http://localhost:${PORT}/${app.slug}/`;

// Uses the Chrome already on the machine and never downloads a browser: cloud sessions
// can't reach Playwright's download host, but have Chrome at CHROME_PATH.
const chromePath = process.env.CLAUDE_CODE_REMOTE === "true" ? process.env.CHROME_PATH : undefined;

// The app is tested as built (`npm run build` first), served with its real security policy.
// The viewport is a small Chromebook window.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 720 },
    locale: "en-GB",
    baseURL,
    trace: "retain-on-failure",
    ...(chromePath ? { launchOptions: { executablePath: chromePath } } : { channel: "chrome" }),
  },
  webServer: {
    command: `node e2e/serve.mjs ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
