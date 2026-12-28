import "server-only";

import type {
  ExtractionAttemptState,
  PrismaClient,
} from "@/generated/prisma/client";

export type CreditReservation =
  | { status: "reserved" | "monthly_limit" | "daily_limit" | "owner_missing" }
  | { status: "duplicate"; state: ExtractionAttemptState };

export function createUsageRepository(
  prisma: PrismaClient,
  limits: { monthly: number; daily: number },
  clock: () => Date = () => new Date(),
) {
  async function reserve(
    userId: string,
    requestId: string,
  ): Promise<CreditReservation> {
    return prisma.$transaction(
      async (db) => {
        // Serialize admissions for this owner, even before their first bucket exists.
        const owner = await db.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "user" WHERE "id" = ${userId} FOR NO KEY UPDATE
      `;
        if (!owner.length) return { status: "owner_missing" };

        const duplicate = await db.extractionAttempt.findUnique({
          where: { userId_requestId: { userId, requestId } },
          select: { state: true },
        });
        if (duplicate) return { status: "duplicate", state: duplicate.state };

        const now = clock();
        const year = now.getUTCFullYear();
        const month = now.getUTCMonth();
        const dayStart = new Date(Date.UTC(year, month, now.getUTCDate()));
        const periodStart = new Date(Date.UTC(year, month, 1));

        // Failed attempts still count towards the daily model-call ceiling.
        const dailyAttempts = await db.extractionAttempt.count({
          where: { userId, createdAt: { gte: dayStart } },
        });
        if (dailyAttempts >= limits.daily) return { status: "daily_limit" };

        const bucketKey = { userId, periodStart };
        const bucket = await db.usageBucket.findUnique({
          where: { userId_periodStart: bucketKey },
          select: { used: true },
        });
        if (bucket && bucket.used >= limits.monthly)
          return { status: "monthly_limit" };

        await db.usageBucket.upsert({
          where: { userId_periodStart: bucketKey },
          create: { ...bucketKey, used: 1 },
          update: { used: { increment: 1 } },
        });
        await db.extractionAttempt.create({
          data: { userId, requestId, periodStart, createdAt: now },
        });
        return { status: "reserved" };
      },
      { isolationLevel: "ReadCommitted" },
    );
  }

  async function complete(userId: string, requestId: string) {
    const result = await prisma.extractionAttempt.updateMany({
      where: { userId, requestId, state: "RESERVED" },
      data: { state: "SUCCEEDED", finishedAt: clock() },
    });
    if (result.count !== 1)
      throw new Error("Could not finalize the extraction reservation.");
  }

  async function refund(userId: string, requestId: string) {
    await prisma.$transaction(async (db) => {
      const [attempt] = await db.extractionAttempt.updateManyAndReturn({
        where: { userId, requestId, state: "RESERVED" },
        data: { state: "FAILED", finishedAt: clock() },
        select: { periodStart: true },
      });
      if (!attempt) return;

      // The conditional state transition lets exactly one caller refund the original bucket.
      await db.usageBucket.update({
        where: {
          userId_periodStart: { userId, periodStart: attempt.periodStart },
          used: { gt: 0 },
        },
        data: { used: { decrement: 1 } },
      });
    });
  }

  return { reserve, complete, refund };
}
