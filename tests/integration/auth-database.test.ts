import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { getPrisma } from "@/lib/db/prisma";

vi.mock("server-only", () => ({}));

function getTestDatabase() {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "Set TEST_DATABASE_URL to a migrated, isolated PostgreSQL database.",
    );
  }
  vi.stubEnv("DATABASE_URL", databaseUrl);
  return getPrisma();
}

let prisma: ReturnType<typeof getTestDatabase>;

beforeAll(() => {
  prisma = getTestDatabase();
});

afterAll(async () => {
  await prisma?.$disconnect();
  vi.unstubAllEnvs();
});

it("persists a session for its owner and cascades it when the user is deleted", async () => {
  const userId = randomUUID();
  const token = randomUUID();

  await prisma.$transaction(async (db) => {
    await db.user.create({
      data: {
        id: userId,
        name: "Synthetic Recruiter",
        email: `${userId}@example.test`,
      },
    });
    await db.session.create({
      data: {
        id: randomUUID(),
        token,
        userId,
        expiresAt: new Date("2030-01-01T00:00:00Z"),
      },
    });

    const session = await db.session.findUniqueOrThrow({
      where: { token },
      include: { user: true },
    });
    expect(session.user.id).toBe(userId);

    await db.user.delete({ where: { id: userId } });
    expect(await db.session.findUnique({ where: { token } })).toBeNull();
  });
});
