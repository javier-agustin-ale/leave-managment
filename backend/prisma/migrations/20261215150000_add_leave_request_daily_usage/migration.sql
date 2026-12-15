CREATE TABLE "LeaveRequestDailyUsage" (
    "leaveRequestId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "workingDays" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "LeaveRequestDailyUsage_pkey" PRIMARY KEY ("leaveRequestId", "date")
);

CREATE INDEX "LeaveRequestDailyUsage_date_leaveRequestId_idx"
    ON "LeaveRequestDailyUsage"("date", "leaveRequestId");

ALTER TABLE "LeaveRequestDailyUsage"
    ADD CONSTRAINT "LeaveRequestDailyUsage_leaveRequestId_fkey"
    FOREIGN KEY ("leaveRequestId")
    REFERENCES "LeaveRequest"("id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;
