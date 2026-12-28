import { z } from "zod";

import {
  savedTemplateSchema,
  templateHeadersSchema,
  type SavedTemplate,
  type TemplateDraft,
} from "@/features/templates/template.schema";
import { ensureApiSuccess, readApiData } from "@/lib/http/api-client";

export async function fetchTemplates(signal?: AbortSignal) {
  return readApiData(
    await fetch("/api/templates", { signal, cache: "no-store" }),
    z.array(savedTemplateSchema),
  );
}

export async function saveTemplate(
  draft: TemplateDraft,
  id?: SavedTemplate["id"],
) {
  return readApiData(
    await fetch(id ? `/api/templates/${id}` : "/api/templates", {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    }),
    savedTemplateSchema,
  );
}

export async function removeTemplate(id: string) {
  await ensureApiSuccess(
    await fetch(`/api/templates/${id}`, { method: "DELETE" }),
  );
}

export async function importTemplateHeaders(file: File) {
  const form = new FormData();
  form.set("file", file);
  const result = await readApiData(
    await fetch("/api/templates/inspect", { method: "POST", body: form }),
    z.object({ headers: templateHeadersSchema }),
  );
  return result.headers;
}
