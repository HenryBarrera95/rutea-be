-- CreateEnum
CREATE TYPE "ZoneStatus" AS ENUM ('AVAILABLE', 'CAPTURED', 'DISPUTED', 'VULNERABLE');

-- CreateTable
CREATE TABLE "Zone" (
    "id" TEXT NOT NULL,
    "h3Id" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "capturedBy" TEXT,
    "capturedAt" TIMESTAMP(3),
    "status" "ZoneStatus" NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Zone_h3Id_key" ON "Zone"("h3Id");

-- CreateIndex
CREATE INDEX "Zone_h3Id_idx" ON "Zone"("h3Id");

-- CreateIndex
CREATE INDEX "Zone_capturedBy_idx" ON "Zone"("capturedBy");

-- CreateIndex
CREATE INDEX "Zone_status_idx" ON "Zone"("status");

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_capturedBy_fkey" FOREIGN KEY ("capturedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
