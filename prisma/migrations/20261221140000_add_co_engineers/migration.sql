-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "helpRequestedAt" TIMESTAMP(3),
ADD COLUMN     "solvedById" TEXT;

-- CreateTable
CREATE TABLE "_TicketCoEngineers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TicketCoEngineers_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_TicketCoEngineers_B_index" ON "_TicketCoEngineers"("B");

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_solvedById_fkey" FOREIGN KEY ("solvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TicketCoEngineers" ADD CONSTRAINT "_TicketCoEngineers_A_fkey" FOREIGN KEY ("A") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TicketCoEngineers" ADD CONSTRAINT "_TicketCoEngineers_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

