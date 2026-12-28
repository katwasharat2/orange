import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";

import type {
  TemplateDraft,
  TemplatePatch,
} from "@/features/templates/template.schema";
import { getPrisma } from "@/lib/db/prisma";

const templateData = { id: true, name: true, columns: true, revision: true };

export function createTemplateRepository(prisma: PrismaClient = getPrisma()) {
  return {
    list: (ownerId: string) =>
      prisma.template.findMany({
        where: { ownerId },
        orderBy: { name: "asc" },
        select: templateData,
      }),
    find: (ownerId: string, id: string) =>
      prisma.template.findUnique({
        where: { id, ownerId },
        select: templateData,
      }),
    create: (ownerId: string, draft: TemplateDraft) =>
      prisma.template.create({
        data: { ownerId, ...draft },
        select: templateData,
      }),
    async update(ownerId: string, id: string, patch: TemplatePatch) {
      const [template] = await prisma.template.updateManyAndReturn({
        where: { id, ownerId },
        data: { ...patch, revision: { increment: 1 } },
        select: templateData,
      });
      return template;
    },
    async delete(ownerId: string, id: string) {
      const { count } = await prisma.template.deleteMany({
        where: { id, ownerId },
      });
      return count === 1;
    },
  };
}
