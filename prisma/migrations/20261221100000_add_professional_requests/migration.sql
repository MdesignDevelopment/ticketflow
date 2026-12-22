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

-- CreateIndex
CREATE UNIQUE INDEX "ProfessionalRequestSection_name_key" ON "ProfessionalRequestSection"("name");

-- CreateIndex
CREATE INDEX "ProfessionalRequestLink_sectionId_idx" ON "ProfessionalRequestLink"("sectionId");

-- AddForeignKey
ALTER TABLE "ProfessionalRequestLink" ADD CONSTRAINT "ProfessionalRequestLink_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ProfessionalRequestSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
