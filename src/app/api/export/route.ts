import {
  EXPORT_FILENAME,
  exportRequestSchema,
} from "@/features/export/export.schema";
import { exportApprovedRows } from "@/features/export/export.service";
import { XLSX_MIME } from "@/features/templates/template.schema";
import { privateHeaders } from "@/lib/http/api-response";
import { handlePrivateApi } from "@/lib/http/private-api";
import { readJsonInput } from "@/lib/http/read-request";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handlePrivateApi(request, async ({ ownerId, requestId }) => {
    const input = await readJsonInput(request, exportRequestSchema, 512 * 1024);
    const exported = await exportApprovedRows(ownerId, input);
    const headers = new Headers(privateHeaders(requestId));
    headers.set("X-Content-Type-Options", "nosniff");
    if (exported.format === "xlsx") {
      headers.set("Content-Type", XLSX_MIME);
      headers.set(
        "Content-Disposition",
        `attachment; filename="${EXPORT_FILENAME}"`,
      );
    } else {
      headers.set("Content-Type", "text/tab-separated-values; charset=utf-8");
    }
    return new Response(exported.body, { headers });
  });
}
