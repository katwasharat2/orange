import {
  MAX_TEMPLATE_JSON_BYTES,
  templateIdSchema,
  templatePatchSchema,
} from "@/features/templates/template.schema";
import { createTemplateService } from "@/features/templates/template.service";
import { privateApiResponse, privateHeaders } from "@/lib/http/api-response";
import { handlePrivateApi } from "@/lib/http/private-api";
import { readJsonInput, validateApiInput } from "@/lib/http/read-request";

type TemplateRouteContext = { params: Promise<{ id: string }> };

export async function PATCH(
  request: Request,
  { params }: TemplateRouteContext,
) {
  return handlePrivateApi(request, async ({ ownerId, requestId }) => {
    const id = validateApiInput(templateIdSchema, (await params).id);
    const input = await readJsonInput(
      request,
      templatePatchSchema,
      MAX_TEMPLATE_JSON_BYTES,
    );
    const template = await createTemplateService().update(ownerId, id, input);
    return privateApiResponse(requestId, { data: template });
  });
}

export async function DELETE(
  request: Request,
  { params }: TemplateRouteContext,
) {
  return handlePrivateApi(request, async ({ ownerId, requestId }) => {
    const id = validateApiInput(templateIdSchema, (await params).id);
    await createTemplateService().delete(ownerId, id);
    return new Response(null, {
      status: 204,
      headers: privateHeaders(requestId),
    });
  });
}
