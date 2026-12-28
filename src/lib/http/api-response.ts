import "server-only";

export function privateHeaders(requestId: string) {
  return { "Cache-Control": "private, no-store", "X-Request-Id": requestId };
}

export function privateApiResponse(
  requestId: string,
  body: unknown,
  status = 200,
) {
  return Response.json(body, {
    status,
    headers: privateHeaders(requestId),
  });
}
