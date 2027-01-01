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
      "node --import ./tests/e2e/google-oauth-stub.mjs --import ./tests/e2e/ai-provider-stub.mjs ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3201",
    env: {
      DATABASE_URL: testDatabaseUrl,
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: "synthetic-secret-for-isolated-playwright-tests-only",
      GOOGLE_CLIENT_ID: "rowready-e2e.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "synthetic-google-secret",
      GEMINI_API_KEY: "synthetic-gemini-key",
      AI_PROVIDER: "",
      AI_MODEL: "",
      GEMINI_MODEL: "gemini-e2e",
      AI_OUTPUT_MODE: "schema",
      AI_TIMEOUT_MS: "20000",
      AI_MAX_RETRIES: "0",
      AI_MAX_OUTPUT_TOKENS: "4096",
      AI_FALLBACK_ENABLED: "true",
      AI_FALLBACK_PROVIDER: "openai",
      AI_FALLBACK_MODEL: "openai-e2e",
      AI_FALLBACK_OUTPUT_MODE: "schema",
      OPENAI_API_KEY: "synthetic-openai-key",
      FREE_MONTHLY_LIMIT: "3",
      EXTRACTION_DAILY_LIMIT: "7",
    },
    url: `${baseURL}/sign-in`,
    timeout: 60_000,
  },
});
