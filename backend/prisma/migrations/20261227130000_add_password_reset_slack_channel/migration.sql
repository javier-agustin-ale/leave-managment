ALTER TABLE "CompanySlackIntegration"
ADD COLUMN "passwordResetNotificationsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "passwordResetWebhookUrlEncrypted" TEXT,
ADD COLUMN "passwordResetChannelName" TEXT;
