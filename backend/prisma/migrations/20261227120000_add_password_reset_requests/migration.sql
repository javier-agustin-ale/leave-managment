
CREATE TYPE "PasswordResetRequestStatus" AS ENUM (
  'PENDING',
  'APPROVED'
);

CREATE TABLE "PasswordResetRequest" (
  "id" UUID NOT NULL,
  "companyId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "status" "PasswordResetRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewerId" UUID,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),

  CONSTRAINT "PasswordResetRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PasswordResetRequest_companyId_status_requestedAt_idx"
ON "PasswordResetRequest"("companyId", "status", "requestedAt");

CREATE INDEX "PasswordResetRequest_userId_status_idx"
ON "PasswordResetRequest"("userId", "status");

CREATE INDEX "PasswordResetRequest_reviewerId_idx"
ON "PasswordResetRequest"("reviewerId");

CREATE UNIQUE INDEX "PasswordResetRequest_one_pending_per_user"
ON "PasswordResetRequest"("userId")
WHERE "status" = 'PENDING';

ALTER TABLE "PasswordResetRequest"
ADD CONSTRAINT "PasswordResetRequest_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasswordResetRequest"
ADD CONSTRAINT "PasswordResetRequest_userId_companyId_fkey"
FOREIGN KEY ("userId", "companyId") REFERENCES "User"("id", "companyId")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasswordResetRequest"
ADD CONSTRAINT "PasswordResetRequest_reviewerId_fkey"
FOREIGN KEY ("reviewerId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
