-- AlterTable
ALTER TABLE "LeaveRequest"
ADD COLUMN "backupTeamLeaderId" UUID,
ADD COLUMN "reviewerId" UUID;

-- CreateIndex
CREATE INDEX "LeaveRequest_backupTeamLeaderId_idx" ON "LeaveRequest"("backupTeamLeaderId");
CREATE INDEX "LeaveRequest_reviewerId_idx" ON "LeaveRequest"("reviewerId");

-- AddForeignKey
ALTER TABLE "LeaveRequest"
ADD CONSTRAINT "LeaveRequest_backupTeamLeaderId_fkey"
FOREIGN KEY ("backupTeamLeaderId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest"
ADD CONSTRAINT "LeaveRequest_reviewerId_fkey"
FOREIGN KEY ("reviewerId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
