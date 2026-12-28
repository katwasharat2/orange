import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";

import { getPrisma } from "@/lib/db/prisma";
import { readAuthEnvironment, readGoogleCredentials } from "@/lib/env";

function createAuth() {
  const { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } =
    readAuthEnvironment(process.env);
  const google = readGoogleCredentials(process.env);

  return betterAuth({
    appName: "RowReady AI",
    baseURL,
    secret,
    database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
    socialProviders: google ? { google } : {},
    account: { encryptOAuthTokens: true },
    telemetry: { enabled: false },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}
