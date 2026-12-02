-- AlterTable
ALTER TABLE "RelationshipAction" ADD COLUMN     "batchId" TEXT;

-- CreateTable
CREATE TABLE "ActionBatch" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ActionType" NOT NULL,
    "source" "ActionSource" NOT NULL,
    "total" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ActionBatch_userId_createdAt_idx" ON "ActionBatch"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "RelationshipAction" ADD CONSTRAINT "RelationshipAction_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ActionBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionBatch" ADD CONSTRAINT "ActionBatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
