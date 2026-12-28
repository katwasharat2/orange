import { defineConfig, devices } from "@playwright/test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error(
    "Set TEST_DATABASE_URL to a migrated, isolated PostgreSQL database.",
  );
}

const baseURL = "http://127.0.0.1:3201";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
    },
  ],
  webServer: {
    command:
      "node --import ./tests/e2e/google-oauth-stub.mjs --import ./tests/e2e/gemini-stub.mjs ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3201",
    env: {
      DATABASE_URL: testDatabaseUrl,
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: "synthetic-secret-for-isolated-playwright-tests-only",
      GOOGLE_CLIENT_ID: "rowready-e2e.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "synthetic-google-secret",
      GEMINI_API_KEY: "synthetic-gemini-key",
      GEMINI_MODEL: "gemini-e2e",
      FREE_MONTHLY_LIMIT: "1",
      EXTRACTION_DAILY_LIMIT: "5",
    },
    url: `${baseURL}/sign-in`,
    timeout: 60_000,
  },
});
