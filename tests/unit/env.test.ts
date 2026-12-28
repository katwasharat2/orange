import { describe, expect, it, vi } from "vitest";

import {
  readAuthEnvironment,
  readDatabaseUrl,
  readGoogleCredentials,
} from "@/lib/env";

vi.mock("server-only", () => ({}));

describe("server environment", () => {
  it("accepts PostgreSQL URLs and rejects other protocols without echoing values", () => {
    const url = "postgresql://user:example@localhost:5432/rowready";
    expect(readDatabaseUrl({ DATABASE_URL: url })).toBe(url);
    expect(() =>
      readDatabaseUrl({
        DATABASE_URL: "mysql://user:example@localhost:3306/test",
      }),
    ).toThrow("Set DATABASE_URL to a PostgreSQL connection URL.");
  });

  it("requires an auth secret of at least 32 characters", () => {
    expect(() =>
      readAuthEnvironment({
        BETTER_AUTH_SECRET: "too-short",
        BETTER_AUTH_URL: "http://localhost:3000",
      }),
    ).toThrow("Invalid auth environment variables: BETTER_AUTH_SECRET.");
  });

  it("accepts an auth origin and rejects a URL with a path or an invalid URL", () => {
    const secret = "synthetic-auth-secret-for-unit-testing";
    expect(
      readAuthEnvironment({
        BETTER_AUTH_SECRET: secret,
        BETTER_AUTH_URL: "https://rowready.example",
      }).BETTER_AUTH_URL,
    ).toBe("https://rowready.example");

    for (const url of ["https://rowready.example/dashboard", "invalid-url"]) {
      expect(() =>
        readAuthEnvironment({
          BETTER_AUTH_SECRET: secret,
          BETTER_AUTH_URL: url,
        }),
      ).toThrow("Invalid auth environment variables: BETTER_AUTH_URL.");
    }
  });

  it("disables Google when both credentials are blank", () => {
    expect(
      readGoogleCredentials({
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: " ",
      }),
    ).toBeUndefined();
  });

  it("requires both Google credentials before enabling the provider", () => {
    expect(() =>
      readGoogleCredentials({ GOOGLE_CLIENT_ID: "test-client" }),
    ).toThrow("Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");
    expect(
      readGoogleCredentials({
        GOOGLE_CLIENT_ID: "test-client",
        GOOGLE_CLIENT_SECRET: "test-secret",
      }),
    ).toEqual({ clientId: "test-client", clientSecret: "test-secret" });
  });
});
