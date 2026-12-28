import { readTemplateUpload } from "@/features/templates/read-template-upload";
import { inspectTemplateHeaders } from "@/features/templates/template-inspection.service";
import { privateApiResponse } from "@/lib/http/api-response";
import { handlePrivateApi } from "@/lib/http/private-api";

export const runtime = "nodejs";
export const maxDuration = 20;

export async function POST(request: Request) {
  return handlePrivateApi(request, async ({ requestId }) => {
    const headers = await inspectTemplateHeaders(
      await readTemplateUpload(request),
    );
    return privateApiResponse(requestId, { data: { headers } });
  });
}
