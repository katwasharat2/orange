import {
  MAX_TEMPLATE_JSON_BYTES,
  templateDraftSchema,
} from "@/features/templates/template.schema";
import { createTemplateService } from "@/features/templates/template.service";
import { privateApiResponse } from "@/lib/http/api-response";
import { handlePrivateApi } from "@/lib/http/private-api";
import { readJsonInput } from "@/lib/http/read-request";

export async function GET(request: Request) {
  return handlePrivateApi(request, async ({ ownerId, requestId }) =>
    privateApiResponse(requestId, {
      data: await createTemplateService().list(ownerId),
    }),
  );
}

export async function POST(request: Request) {
  return handlePrivateApi(request, async ({ ownerId, requestId }) => {
    const input = await readJsonInput(
      request,
      templateDraftSchema,
      MAX_TEMPLATE_JSON_BYTES,
    );
    const template = await createTemplateService().create(ownerId, input);
    return privateApiResponse(requestId, { data: template }, 201);
  });
}
