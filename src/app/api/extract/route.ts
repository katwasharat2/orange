import { randomUUID } from "node:crypto";

import { toExtractionApiError } from "@/features/extraction/extraction-http-errors";
import { extractCandidate } from "@/features/extraction/extraction.service";
import { readExtractionRequest } from "@/features/extraction/read-extraction-request";
import { createUsageRepository } from "@/features/usage/usage.repository";
import { AiError } from "@/lib/ai/ai-errors";
import { createModelProvider } from "@/lib/ai/provider-factory";
import { getSessionUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";
import { readAuthEnvironment, readUsageLimits } from "@/lib/env";
import { ApiError } from "@/lib/http/api-error";
import { privateApiResponse } from "@/lib/http/api-response";

export const runtime = "nodejs";
export const maxDuration = 45;

export async function POST(request: Request) {
  const requestId = randomUUID();
  try {
    const user = await getSessionUser(request.headers);
    if (!user)
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Sign in to extract candidate details.",
      );

    const { BETTER_AUTH_URL } = readAuthEnvironment(process.env);
    if (request.headers.get("origin") !== BETTER_AUTH_URL) {
      throw new ApiError(
        403,
        "UNTRUSTED_ORIGIN",
        "The extraction request must come from this workspace.",
      );
    }

    const input = await readExtractionRequest(request);
    const provider = createModelProvider(process.env, (attempt) =>
      console.info({ event: "ai.provider_attempt", requestId, ...attempt }),
    );

    const result = await extractCandidate(
      { userId: user.id, input },
      {
        provider,
        signal: request.signal,
        usage: createUsageRepository(getPrisma(), readUsageLimits(process.env)),
      },
    );
    return privateApiResponse(requestId, { data: result });
  } catch (error) {
    const known = toExtractionApiError(error);
    if (error instanceof AiError && error.options.variable) {
      console.warn({
        event: "ai.configuration_error",
        requestId,
        errorCategory: error.code,
        variable: error.options.variable,
      });
    } else if (!known)
      console.error("Extraction request failed", {
        requestId,
        code: "INTERNAL_ERROR",
      });

    return privateApiResponse(
      requestId,
      {
        error: {
          code: known?.code ?? "INTERNAL_ERROR",
          message:
            known?.message ??
            "The workspace could not complete your request. Please try again.",
          fieldErrors: known?.fieldErrors,
        },
      },
      known?.status ?? 500,
    );
  }
}
