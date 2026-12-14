CREATE TYPE "SlackConnectionStatus" AS ENUM (
    'NOT_CONFIGURED',
    'PENDING',
    'CONNECTED',
    'FAILED'
);

CREATE TABLE "CompanySlackIntegration" (
    "companyId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "webhookUrlEncrypted" TEXT,
    "channelName" TEXT,
    "connectionStatus" "SlackConnectionStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanySlackIntegration_pkey" PRIMARY KEY ("companyId")
);

INSERT INTO "CompanySlackIntegration" ("companyId")
SELECT "id" FROM "Company";

ALTER TABLE "CompanySlackIntegration"
ADD CONSTRAINT "CompanySlackIntegration_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CompanyNotificationSettings"
DROP COLUMN "slackEnabled",
DROP COLUMN "slackChannelId";
