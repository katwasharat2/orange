import { randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest";

import { extractCandidate } from "@/features/extraction/extraction.service";
import { createUsageRepository } from "@/features/usage/usage.repository";
import { AiError } from "@/lib/ai/ai-errors";
import { createProviderWithPolicy } from "@/lib/ai/provider-policy";
import { getPrisma } from "@/lib/db/prisma";

vi.mock("server-only", () => ({}));

const now = new Date("2026-12-28T12:00:00Z");
const periodStart = new Date("2026-12-01T00:00:00Z");
const limits = { monthly: 1, daily: 20 };
let prisma: ReturnType<typeof getPrisma>;
let usage: ReturnType<typeof createUsageRepository>;
let userId: string;

beforeAll(() => {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error(
      "Set TEST_DATABASE_URL to a migrated, isolated PostgreSQL database.",
    );
  }
  vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
  prisma = getPrisma();
  usage = createUsageRepository(prisma, limits, () => now);
});

beforeEach(async () => {
  userId = randomUUID();
  await prisma.user.create({
    data: {
      id: userId,
      name: "Synthetic Recruiter",
      email: `${userId}@example.test`,
    },
  });
});

afterEach(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
});

afterAll(async () => {
  await prisma?.$disconnect();
  vi.unstubAllEnvs();
});

it("admits only one concurrent caller for the last monthly credit", async () => {
  const results = await Promise.all(
    Array.from({ length: 8 }, () => usage.reserve(userId, randomUUID())),
  );
  expect(results.filter(({ status }) => status === "reserved")).toHaveLength(1);
  expect(
    results.filter(({ status }) => status === "monthly_limit"),
  ).toHaveLength(7);
  expect(await prisma.extractionAttempt.count({ where: { userId } })).toBe(1);
  await expect(
    prisma.usageBucket.findUnique({
      where: { userId_periodStart: { userId, periodStart } },
    }),
  ).resolves.toMatchObject({ used: 1 });
});

it("deduplicates simultaneous requests and refunds the original credit exactly once", async () => {
  const requestId = randomUUID();
  const results = await Promise.all([
    usage.reserve(userId, requestId),
    usage.reserve(userId, requestId),
  ]);
  expect(results).toEqual(
    expect.arrayContaining([
      { status: "reserved" },
      { status: "duplicate", state: "RESERVED" },
    ]),
  );
  await Promise.all([
    usage.refund(userId, requestId),
    usage.refund(userId, requestId),
  ]);
  await expect(
    prisma.usageBucket.findUnique({
      where: { userId_periodStart: { userId, periodStart } },
    }),
  ).resolves.toMatchObject({ used: 0 });
  await expect(usage.reserve(userId, requestId)).resolves.toEqual({
    status: "duplicate",
    state: "FAILED",
  });
  await expect(usage.reserve(userId, randomUUID())).resolves.toEqual({
    status: "reserved",
  });
});

it("counts refunded calls against the daily ceiling and rolls over in UTC", async () => {
  let current = now;
  const dailyUsage = createUsageRepository(
    prisma,
    { monthly: 15, daily: 1 },
    () => current,
  );
  const requestId = randomUUID();
  await dailyUsage.reserve(userId, requestId);
  await dailyUsage.refund(userId, requestId);
  await expect(dailyUsage.reserve(userId, randomUUID())).resolves.toEqual({
    status: "daily_limit",
  });
  current = new Date("2026-12-29T00:00:00Z");
  await expect(dailyUsage.reserve(userId, randomUUID())).resolves.toEqual({
    status: "reserved",
  });
});

it("scopes idempotency and finalization to the authenticated owner", async () => {
  const requestId = randomUUID();
  await usage.reserve(userId, requestId);
  const otherId = randomUUID();
  await prisma.user.create({
    data: {
      id: otherId,
      name: "Other Recruiter",
      email: `${otherId}@example.test`,
    },
  });
  try {
    await usage.refund(otherId, requestId);
    await expect(usage.reserve(userId, requestId)).resolves.toEqual({
      status: "duplicate",
      state: "RESERVED",
    });
    await expect(usage.reserve(otherId, requestId)).resolves.toEqual({
      status: "reserved",
    });
    await usage.complete(userId, requestId);
    await usage.refund(userId, requestId);
    await expect(usage.reserve(userId, requestId)).resolves.toEqual({
      status: "duplicate",
      state: "SUCCEEDED",
    });
  } finally {
    await prisma.user.delete({ where: { id: otherId } });
  }
});

it("refunds the original UTC monthly bucket after the next month begins", async () => {
  let current = now;
  const rolloverUsage = createUsageRepository(prisma, limits, () => current);
  const decemberRequest = randomUUID();
  await rolloverUsage.reserve(userId, decemberRequest);

  current = new Date("2027-01-01T00:00:00Z");
  await expect(rolloverUsage.reserve(userId, randomUUID())).resolves.toEqual({
    status: "reserved",
  });
  await rolloverUsage.refund(userId, decemberRequest);
  await expect(rolloverUsage.reserve(userId, randomUUID())).resolves.toEqual({
    status: "monthly_limit",
  });

  await expect(
    prisma.usageBucket.findUnique({
      where: { userId_periodStart: { userId, periodStart } },
    }),
  ).resolves.toMatchObject({ used: 0 });
});

it("refunds a failed resume parse in PostgreSQL without a model call", async () => {
  const requestId = randomUUID();
  const generate = vi.fn(async () => ({ candidateCount: "none", facts: [] }));
  await expect(
    extractCandidate(
      {
        userId,
        input: {
          requestId,
          notes: "",
          resume: { kind: "pdf", bytes: Buffer.from("%PDF-1.4\ncorrupt") },
        },
      },
      { usage, provider: { generate } },
    ),
  ).rejects.toMatchObject({ code: "DOCUMENT_UNREADABLE" });
  expect(generate).not.toHaveBeenCalled();
  await expect(
    prisma.extractionAttempt.findUnique({
      where: { userId_requestId: { userId, requestId } },
    }),
  ).resolves.toMatchObject({ state: "FAILED" });
  await expect(
    prisma.usageBucket.findUnique({
      where: { userId_periodStart: { userId, periodStart } },
    }),
  ).resolves.toMatchObject({ used: 0 });
  await expect(usage.reserve(userId, randomUUID())).resolves.toEqual({
    status: "reserved",
  });
});

it.each([true, false])(
  "keeps retry/fallback attempts separate from a single credit when fallback success is %s",
  async (success) => {
    const requestId = randomUUID();
    const notes = "Candidate: River Example";
    const primary = vi
      .fn()
      .mockRejectedValue(new AiError("RATE_LIMIT_EXCEEDED"));
    const fallback = success
      ? vi.fn().mockResolvedValue({
          text: JSON.stringify({
            candidateCount: "one",
            facts: [
              {
                field: "fullName",
                value: "River Example",
                status: "present",
                quotes: [{ source: "notes", quote: notes }],
              },
            ],
          }),
        })
      : vi.fn().mockRejectedValue(new AiError("PROVIDER_UNAVAILABLE"));
    const record = vi.fn();
    const provider = createProviderWithPolicy({
      primary: { provider: "groq", model: "fixture", generate: primary },
      fallback: { provider: "gemini", model: "fixture", generate: fallback },
      record,
      timeoutMs: 1_000,
      maxRetries: 1,
    });
    const extract = () =>
      extractCandidate(
        { userId, input: { requestId, notes } },
        { usage, provider },
      );
    if (success) {
      const result = await extract();
      expect(result.fields.fullName.value).toBe("River Example");
    } else {
      await expect(extract()).rejects.toMatchObject({
        code: "ALL_PROVIDERS_FAILED",
      });
    }
    await expect(extract()).rejects.toMatchObject({
      code: "REQUEST_ALREADY_PROCESSED",
    });
    expect(primary).toHaveBeenCalledTimes(2);
    expect(fallback).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledTimes(3);
    await expect(
      prisma.extractionAttempt.findUnique({
        where: { userId_requestId: { userId, requestId } },
      }),
    ).resolves.toMatchObject({ state: success ? "SUCCEEDED" : "FAILED" });
    await expect(
      prisma.usageBucket.findUnique({
        where: { userId_periodStart: { userId, periodStart } },
      }),
    ).resolves.toMatchObject({ used: success ? 1 : 0 });
  },
);
