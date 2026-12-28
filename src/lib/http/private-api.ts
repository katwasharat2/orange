import "server-only";

import { randomUUID } from "node:crypto";

import { getSessionUser } from "@/lib/auth/require-user";
import { readAuthEnvironment } from "@/lib/env";
import { ApiError } from "@/lib/http/api-error";
import { privateApiResponse } from "@/lib/http/api-response";

export async function handlePrivateApi(
  request: Request,
  operation: (context: {
    ownerId: string;
    requestId: string;
  }) => Promise<Response>,
) {
  const requestId = randomUUID();
  try {
    const user = await getSessionUser(request.headers);
    if (!user) throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
    if (
      request.method !== "GET" &&
      request.headers.get("origin") !==
        readAuthEnvironment(process.env).BETTER_AUTH_URL
    ) {
      throw new ApiError(
        403,
        "UNTRUSTED_ORIGIN",
        "The request must come from this workspace.",
      );
    }
    return await operation({ ownerId: user.id, requestId });
  } catch (error) {
    if (error instanceof ApiError) {
      return privateApiResponse(
        requestId,
        {
          error: {
            code: error.code,
            message: error.message,
            fieldErrors: error.fieldErrors,
          },
        },
        error.status,
      );
    }
    console.error("Workspace request failed", {
      requestId,
      code: "INTERNAL_ERROR",
    });
    return privateApiResponse(
      requestId,
      {
        error: {
          code: "INTERNAL_ERROR",
          message:
            "The workspace could not complete your request. Please try again.",
        },
      },
      500,
    );
  }
}
