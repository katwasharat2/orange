-- CreateEnum
CREATE TYPE "ExtractionAttemptState" AS ENUM ('RESERVED', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "UsageBucket" (
    "userId" TEXT NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "UsageBucket_pkey" PRIMARY KEY ("userId","periodStart")
);

-- CreateTable
CREATE TABLE "ExtractionAttempt" (
    "id" UUID NOT NULL,
    "userId" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "periodStart" TIMESTAMPTZ(3) NOT NULL,
    "state" "ExtractionAttemptState" NOT NULL DEFAULT 'RESERVED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ExtractionAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExtractionAttempt_userId_createdAt_idx" ON "ExtractionAttempt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExtractionAttempt_userId_requestId_key" ON "ExtractionAttempt"("userId", "requestId");

-- AddForeignKey
ALTER TABLE "UsageBucket" ADD CONSTRAINT "UsageBucket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionAttempt" ADD CONSTRAINT "ExtractionAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reject negative usage even if a future writer bypasses the repository.
ALTER TABLE "UsageBucket" ADD CONSTRAINT "UsageBucket_used_nonnegative" CHECK ("used" >= 0);
