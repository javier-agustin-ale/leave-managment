CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

CREATE TYPE "NotificationEventType" AS ENUM (
    'LEAVE_REQUEST_CREATED',
    'LEAVE_REQUEST_APPROVED',
    'LEAVE_REQUEST_REJECTED'
);

CREATE TYPE "NotificationChannel" AS ENUM ('email', 'slack');

CREATE TYPE "NotificationFailureCode" AS ENUM (
    'configuration_error',
    'http_error',
    'invalid_message',
    'invalid_response',
    'missing_company_context',
    'not_configured',
    'provider_unavailable',
    'request_timeout',
    'transport_error',
    'not_implemented'
);

CREATE TABLE "NotificationDelivery" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "leaveRequestId" UUID,
    "recipientUserId" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "eventType" "NotificationEventType" NOT NULL,
    "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "errorInfo" "NotificationFailureCode",
    "attemptCount" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NotificationDelivery_companyId_createdAt_idx"
    ON "NotificationDelivery"("companyId", "createdAt");

CREATE INDEX "NotificationDelivery_companyId_status_createdAt_idx"
    ON "NotificationDelivery"("companyId", "status", "createdAt");

CREATE INDEX "NotificationDelivery_companyId_leaveRequestId_idx"
    ON "NotificationDelivery"("companyId", "leaveRequestId");

CREATE INDEX "NotificationDelivery_companyId_recipientUserId_idx"
    ON "NotificationDelivery"("companyId", "recipientUserId");

ALTER TABLE "NotificationDelivery"
    ADD CONSTRAINT "NotificationDelivery_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
    ADD CONSTRAINT "NotificationDelivery_leaveRequestId_fkey"
    FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
    ADD CONSTRAINT "NotificationDelivery_recipientUserId_fkey"
    FOREIGN KEY ("recipientUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
