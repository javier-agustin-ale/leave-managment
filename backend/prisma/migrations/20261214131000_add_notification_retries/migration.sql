ALTER TABLE "NotificationDelivery"
    ALTER COLUMN "attemptCount" SET DEFAULT 0,
    ADD COLUMN "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "lockedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "NotificationDelivery_companyId_leaveRequestId_recipientUserId_channel_eventType_key"
    ON "NotificationDelivery"(
        "companyId",
        "leaveRequestId",
        "recipientUserId",
        "channel",
        "eventType"
    );

CREATE INDEX "NotificationDelivery_status_nextAttemptAt_idx"
    ON "NotificationDelivery"("status", "nextAttemptAt");
