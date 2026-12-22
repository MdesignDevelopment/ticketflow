-- CreateEnum
CREATE TYPE "OnHoldReason" AS ENUM ('WAITING_PARTNER', 'WAITING_INTERNAL', 'WAITING_L2', 'WAITING_MEETING', 'SYSTEM_PROBLEM', 'OUT_OF_SCOPE', 'OTHER');

-- CreateEnum
CREATE TYPE "EscalationReason" AS ENUM ('NEEDS_L2_RIGHTS', 'NEEDS_L2_TOOLING', 'SYSTEM_BUG', 'MARLIN_DATA_ISSUE', 'OTHER');

-- CreateEnum
CREATE TYPE "EscalationRequestState" AS ENUM ('PENDING', 'APPROVED', 'ASSIGNED', 'SOLVED_BY_REVIEWER', 'SENT_BACK', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "EscalationRoute" AS ENUM ('FAST_LANE', 'REVIEW', 'REWORK');

-- CreateEnum
CREATE TYPE "EscalationVerdict" AS ENUM ('VALID', 'VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID');

-- CreateEnum
CREATE TYPE "VerdictSource" AS ENUM ('REVIEWER', 'OUTCOME', 'CONTEST');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'FINAL');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('ADDRESSES', 'AAP', 'POSTING_SESSION', 'SIDE_PROJECT', 'OTHER');

-- CreateEnum
CREATE TYPE "IncidentType" AS ENUM ('OUTAGE', 'SYSTEM_CRASH', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportExportFormat" AS ENUM ('PDF', 'XLSX');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('TICKET_ASSIGNED', 'COENGINEER_ADDED', 'ESCALATION_REQUESTED', 'ESCALATION_DECIDED');

-- CreateEnum
CREATE TYPE "UnavailabilityKind" AS ENUM ('LEAVE', 'PROJECT');

-- AlterEnum
ALTER TYPE "TicketStatus" ADD VALUE 'REOPENED';

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "escalationReason" "EscalationReason",
ADD COLUMN     "firstReplyAt" TIMESTAMP(3),
ADD COLUMN     "helpRequestedAt" TIMESTAMP(3),
ADD COLUMN     "lastReminderAt" TIMESTAMP(3),
ADD COLUMN     "onHoldReason" "OnHoldReason",
ADD COLUMN     "receivedAt" TIMESTAMP(3),
ADD COLUMN     "reopenCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "solvedAt" TIMESTAMP(3),
ADD COLUMN     "solvedById" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "canReviewEscalations" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "DashboardSetting" (
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "DashboardSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "framePreset" TEXT NOT NULL,
    "fromDay" TEXT NOT NULL,
    "toDay" TEXT NOT NULL,
    "prevFromDay" TEXT,
    "prevToDay" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'DRAFT',
    "bodyHtml" TEXT NOT NULL DEFAULT '',
    "blocks" JSONB,
    "figures" JSONB,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finalizedAt" TIMESTAMP(3),

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "projectName" TEXT,
    "hours" DOUBLE PRECISION NOT NULL,
    "description" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "startDay" TEXT NOT NULL,
    "endDay" TEXT,
    "title" TEXT NOT NULL,
    "type" "IncidentType" NOT NULL,
    "description" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportExport" (
    "id" TEXT NOT NULL,
    "reportId" TEXT,
    "reportTitle" TEXT NOT NULL,
    "fromDay" TEXT NOT NULL,
    "toDay" TEXT NOT NULL,
    "reportStatus" "ReportStatus" NOT NULL,
    "format" "ReportExportFormat" NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "exportedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedChart" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedChart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalRequestSection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfessionalRequestSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalRequestLink" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "sectionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfessionalRequestLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "ticketId" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationRead" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationRead_pkey" PRIMARY KEY ("userId","key")
);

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

-- CreateTable
CREATE TABLE "Unavailability" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "UnavailabilityKind" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Unavailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_TicketCoEngineers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TicketCoEngineers_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ActivityEngineers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ActivityEngineers_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "Report_authorId_idx" ON "Report"("authorId");

-- CreateIndex
CREATE INDEX "Report_createdAt_idx" ON "Report"("createdAt");

-- CreateIndex
CREATE INDEX "Activity_day_idx" ON "Activity"("day");

-- CreateIndex
CREATE INDEX "Incident_startDay_idx" ON "Incident"("startDay");

-- CreateIndex
CREATE INDEX "ReportExport_createdAt_idx" ON "ReportExport"("createdAt");

-- CreateIndex
CREATE INDEX "ReportExport_exportedById_idx" ON "ReportExport"("exportedById");

-- CreateIndex
CREATE INDEX "SavedChart_name_idx" ON "SavedChart"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ProfessionalRequestSection_name_key" ON "ProfessionalRequestSection"("name");

-- CreateIndex
CREATE INDEX "ProfessionalRequestLink_sectionId_idx" ON "ProfessionalRequestLink"("sectionId");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_ticketId_idx" ON "Notification"("ticketId");

-- CreateIndex
CREATE INDEX "EscalationRequest_ticketId_idx" ON "EscalationRequest"("ticketId");

-- CreateIndex
CREATE INDEX "EscalationRequest_requestedById_createdAt_idx" ON "EscalationRequest"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "EscalationRequest_state_idx" ON "EscalationRequest"("state");

-- CreateIndex
CREATE INDEX "EscalationVerdictEntry_requestId_createdAt_idx" ON "EscalationVerdictEntry"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "Unavailability_userId_endDate_idx" ON "Unavailability"("userId", "endDate");

-- CreateIndex
CREATE INDEX "_TicketCoEngineers_B_index" ON "_TicketCoEngineers"("B");

-- CreateIndex
CREATE INDEX "_ActivityEngineers_B_index" ON "_ActivityEngineers"("B");

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_solvedById_fkey" FOREIGN KEY ("solvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DashboardSetting" ADD CONSTRAINT "DashboardSetting_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportExport" ADD CONSTRAINT "ReportExport_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportExport" ADD CONSTRAINT "ReportExport_exportedById_fkey" FOREIGN KEY ("exportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedChart" ADD CONSTRAINT "SavedChart_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfessionalRequestLink" ADD CONSTRAINT "ProfessionalRequestLink_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ProfessionalRequestSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "Unavailability" ADD CONSTRAINT "Unavailability_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TicketCoEngineers" ADD CONSTRAINT "_TicketCoEngineers_A_fkey" FOREIGN KEY ("A") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TicketCoEngineers" ADD CONSTRAINT "_TicketCoEngineers_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ActivityEngineers" ADD CONSTRAINT "_ActivityEngineers_A_fkey" FOREIGN KEY ("A") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ActivityEngineers" ADD CONSTRAINT "_ActivityEngineers_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

