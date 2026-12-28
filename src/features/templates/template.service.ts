import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { createTemplateRepository } from "@/features/templates/template.repository";
import {
  savedTemplateSchema,
  type TemplateDraft,
  type TemplatePatch,
} from "@/features/templates/template.schema";
import { ApiError } from "@/lib/http/api-error";

function templateNotFound() {
  return new ApiError(
    404,
    "TEMPLATE_NOT_FOUND",
    "This template is unavailable.",
  );
}

async function saveTemplate(write: () => Promise<unknown>) {
  try {
    const record = await write();
    if (!record) throw templateNotFound();
    return savedTemplateSchema.parse(record);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ApiError(
        409,
        "TEMPLATE_NAME_EXISTS",
        "You already have a template with that name.",
      );
    }
    throw error;
  }
}

export function createTemplateService(repository = createTemplateRepository()) {
  return {
    async list(ownerId: string) {
      return (await repository.list(ownerId)).map((record) =>
        savedTemplateSchema.parse(record),
      );
    },
    async getTemplateForOwner(ownerId: string, id: string) {
      const record = await repository.find(ownerId, id);
      if (!record) throw templateNotFound();
      return savedTemplateSchema.parse(record);
    },
    create(ownerId: string, draft: TemplateDraft) {
      return saveTemplate(() => repository.create(ownerId, draft));
    },
    update(ownerId: string, id: string, patch: TemplatePatch) {
      return saveTemplate(() => repository.update(ownerId, id, patch));
    },
    async delete(ownerId: string, id: string) {
      if (!(await repository.delete(ownerId, id))) throw templateNotFound();
    },
  };
}
