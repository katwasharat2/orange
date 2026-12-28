import "server-only";

export function privateApiResponse(
  requestId: string,
  body: unknown,
  status = 200,
) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Request-Id": requestId,
    },
  });
}
