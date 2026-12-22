-- CreateEnum
CREATE TYPE "EscalationRequestState" AS ENUM ('PENDING', 'APPROVED', 'ASSIGNED', 'SOLVED_BY_REVIEWER', 'SENT_BACK', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "EscalationRoute" AS ENUM ('FAST_LANE', 'REVIEW', 'REWORK');

-- CreateEnum
CREATE TYPE "EscalationVerdict" AS ENUM ('VALID', 'VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID');

-- CreateEnum
CREATE TYPE "VerdictSource" AS ENUM ('REVIEWER', 'OUTCOME', 'CONTEST');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'ESCALATION_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'ESCALATION_DECIDED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "canReviewEscalations" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "EscalationRequest" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" "EscalationReason" NOT NULL,
    "evidence" JSONB NOT NULL,
    "evidenceScore" INTEGER NOT NULL,
    "evidenceParts" JSONB NOT NULL,
    "suggestedRoute" "EscalationRoute" NOT NULL,
    "route" "EscalationRoute" NOT NULL,
    "engineVersion" INTEGER NOT NULL,
    "settingsSnap" JSONB NOT NULL,
    "urgent" BOOLEAN NOT NULL,
    "late" BOOLEAN NOT NULL,
    "selfApproved" BOOLEAN NOT NULL DEFAULT false,
    "sampled" BOOLEAN NOT NULL DEFAULT false,
    "state" "EscalationRequestState" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "assignedToId" TEXT,
    "solutionId" TEXT,
    "contestNote" TEXT,
    "contestedAt" TIMESTAMP(3),
    "autoWithdrawn" BOOLEAN NOT NULL DEFAULT false,
    "overrideNote" TEXT,
    "whatChanged" TEXT,
    "needsAdminVerdict" BOOLEAN NOT NULL DEFAULT false,
    "contestResolvedById" TEXT,
    "contestResolvedAt" TIMESTAMP(3),

    CONSTRAINT "EscalationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EscalationVerdictEntry" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "verdict" "EscalationVerdict" NOT NULL,
    "source" "VerdictSource" NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "byId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EscalationVerdictEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EscalationRequest_ticketId_idx" ON "EscalationRequest"("ticketId");

-- CreateIndex
CREATE INDEX "EscalationRequest_requestedById_createdAt_idx" ON "EscalationRequest"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "EscalationRequest_state_idx" ON "EscalationRequest"("state");

-- CreateIndex
CREATE INDEX "EscalationVerdictEntry_requestId_createdAt_idx" ON "EscalationVerdictEntry"("requestId", "createdAt");

-- AddForeignKey
ALTER TABLE "EscalationRequest" ADD CONSTRAINT "EscalationRequest_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationRequest" ADD CONSTRAINT "EscalationRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationRequest" ADD CONSTRAINT "EscalationRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationRequest" ADD CONSTRAINT "EscalationRequest_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationRequest" ADD CONSTRAINT "EscalationRequest_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationRequest" ADD CONSTRAINT "EscalationRequest_contestResolvedById_fkey" FOREIGN KEY ("contestResolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationVerdictEntry" ADD CONSTRAINT "EscalationVerdictEntry_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "EscalationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationVerdictEntry" ADD CONSTRAINT "EscalationVerdictEntry_byId_fkey" FOREIGN KEY ("byId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

