ALTER TYPE "LeaveType" ADD VALUE 'CHILD_SICK';
ALTER TYPE "LeaveType" ADD VALUE 'EDUCATIONAL_LEAVE';
ALTER TYPE "LeaveType" ADD VALUE 'FAMILY_CARE';

ALTER TABLE "User"
ADD COLUMN "childCount" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "LeaveRequestAnnualUsage" (
    "leaveRequestId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "workingDays" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "LeaveRequestAnnualUsage_pkey" PRIMARY KEY ("leaveRequestId", "year"),
    CONSTRAINT "LeaveRequestAnnualUsage_leaveRequestId_fkey"
        FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "LeaveRequestAnnualUsage_year_idx"
ON "LeaveRequestAnnualUsage"("year");
