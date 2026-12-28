import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { exportRequestSchema } from "@/features/export/export.schema";
import { exportApprovedRows } from "@/features/export/export.service";
import { createTemplateRepository } from "@/features/templates/template.repository";
import { createTemplateService } from "@/features/templates/template.service";
import { templateDraftSchema } from "@/features/templates/template.schema";
import { getPrisma } from "@/lib/db/prisma";
import { syntheticCandidate } from "../fixtures/candidate-values";

vi.mock("server-only", () => ({}));

const first = randomUUID();
const second = randomUUID();
const draft = templateDraftSchema.parse({
  name: "Synthetic client",
  columns: [
    { header: "Notice", field: "noticePeriodDays", required: true },
    { header: "Candidate", field: "fullName", required: true },
  ],
});
let prisma: ReturnType<typeof getPrisma>;
let templates: ReturnType<typeof createTemplateService>;

beforeAll(async () => {
  if (!process.env.TEST_DATABASE_URL)
    throw new Error(
      "Set TEST_DATABASE_URL to a migrated, isolated PostgreSQL database.",
    );
  vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
  prisma = getPrisma();
  templates = createTemplateService(createTemplateRepository(prisma));
  await prisma.user.createMany({
    data: [first, second].map((id) => ({
      id,
      name: "Synthetic Recruiter",
      email: `${id}@example.test`,
    })),
  });
});

afterAll(async () => {
  await prisma?.user.deleteMany({ where: { id: { in: [first, second] } } });
  await prisma?.$disconnect();
  vi.unstubAllEnvs();
});

it("creates, lists, updates and deletes only owned templates", async () => {
  const saved = await templates.create(first, draft);
  expect(saved.columns).toEqual(draft.columns);
  await expect(templates.list(first)).resolves.toEqual([saved]);
  await expect(templates.list(second)).resolves.toEqual([]);
  await expect(
    templates.getTemplateForOwner(second, saved.id),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    templates.update(second, saved.id, { name: "Changed" }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(templates.delete(second, saved.id)).rejects.toMatchObject({
    status: 404,
  });
  await expect(templates.create(first, draft)).rejects.toMatchObject({
    status: 409,
  });
  const sameName = await templates.create(second, draft);
  expect(sameName.id).not.toBe(saved.id);
  const columns = [...draft.columns].reverse();
  const updated = await templates.update(first, saved.id, {
    columns,
    name: "Reordered",
  });
  expect(updated).toMatchObject({
    columns,
    name: "Reordered",
    revision: saved.revision + 1,
  });
  await templates.delete(first, saved.id);
  await expect(
    templates.getTemplateForOwner(first, saved.id),
  ).rejects.toMatchObject({ status: 404 });
  await templates.delete(second, sameName.id);
});

it("checks ownership, current template revision and required fields before serialization", async () => {
  const saved = await templates.create(first, {
    ...draft,
    name: "Export tracker",
  });
  const input = exportRequestSchema.parse({
    templateId: saved.id,
    templateRevision: saved.revision,
    format: "tsv",
    rows: [{ approved: true, values: syntheticCandidate }],
  });
  await expect(
    exportApprovedRows(second, input, templates),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    exportApprovedRows(
      first,
      {
        ...input,
        rows: [
          {
            approved: true,
            values: { ...syntheticCandidate, noticePeriodDays: null },
          },
        ],
      },
      templates,
    ),
  ).rejects.toMatchObject({ status: 422, code: "REQUIRED_FIELDS_MISSING" });
  await expect(exportApprovedRows(first, input, templates)).resolves.toEqual({
    format: "tsv",
    body: "Notice\tCandidate\n0\tRiver Example",
  });
  await templates.update(first, saved.id, { name: "Updated tracker" });
  await expect(
    exportApprovedRows(first, input, templates),
  ).rejects.toMatchObject({ status: 409, code: "TEMPLATE_CHANGED" });
  await templates.delete(first, saved.id);
});
