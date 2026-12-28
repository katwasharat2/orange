import { z } from "zod";

const apiErrorSchema = z.object({ error: z.object({ message: z.string() }) });

export async function ensureApiSuccess(response: Response) {
  if (response.ok) return;
  const result = apiErrorSchema.safeParse(
    await response.json().catch(() => null),
  );
  throw new Error(
    result.success
      ? result.data.error.message
      : "The workspace could not complete the request. Try again.",
  );
}

export async function readApiData<T>(response: Response, schema: z.ZodType<T>) {
  await ensureApiSuccess(response);
  const result = z.object({ data: schema }).safeParse(await response.json());
  if (!result.success)
    throw new Error("The workspace returned an unreadable response.");
  return result.data.data;
}
