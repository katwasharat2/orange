import "server-only";

import { z } from "zod";

type Environment = Readonly<Record<string, string | undefined>>;

const databaseEnvironment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
});

const authEnvironment = z.object({
  BETTER_AUTH_SECRET: z.string().trim().min(32),
  BETTER_AUTH_URL: z
    .url({ protocol: /^https?$/ })
    .pipe(
      z.string().refine((value) => {
        const url = new URL(value);
        return (
          url.pathname === "/" &&
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash
        );
      }, "Must be an HTTP(S) origin"),
    )
    .transform((value) => new URL(value).origin),
});

const googleCredentials = z.object({
  clientId: z.string().trim().min(1),
  clientSecret: z.string().trim().min(1),
});

export function readDatabaseUrl(environment: Environment) {
  const result = databaseEnvironment.safeParse(environment);
  if (!result.success) {
    throw new Error("Set DATABASE_URL to a PostgreSQL connection URL.");
  }
  return result.data.DATABASE_URL;
}

export function readAuthEnvironment(environment: Environment) {
  const result = authEnvironment.safeParse(environment);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid auth environment variables: ${names.join(", ")}.`);
  }
  return result.data;
}

export function readGoogleCredentials(environment: Environment) {
  const clientId = environment.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = environment.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId && !clientSecret) {
    return undefined;
  }

  const result = googleCredentials.safeParse({ clientId, clientSecret });
  if (!result.success) {
    throw new Error(
      "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.",
    );
  }

  return result.data;
}

const geminiEnvironment = z.object({
  apiKey: z.string().trim().min(1),
  model: z
    .string()
    .trim()
    .regex(/^(?:models\/)?gemini-[\w.-]+$/),
});

const usageLimit = z.coerce.number().int().min(1).max(10_000);
const usageEnvironment = z.object({
  monthly: usageLimit.default(15),
  daily: usageLimit.default(10),
});

export function readGeminiEnvironment(environment: Environment) {
  const result = geminiEnvironment.safeParse({
    apiKey: environment.GEMINI_API_KEY,
    model: environment.GEMINI_MODEL,
  });
  return result.success ? result.data : undefined;
}

export function readUsageLimits(environment: Environment) {
  const result = usageEnvironment.safeParse({
    monthly: environment.FREE_MONTHLY_LIMIT,
    daily: environment.EXTRACTION_DAILY_LIMIT,
  });
  if (!result.success)
    throw new Error(
      "Set valid FREE_MONTHLY_LIMIT and EXTRACTION_DAILY_LIMIT values.",
    );
  return result.data;
}
