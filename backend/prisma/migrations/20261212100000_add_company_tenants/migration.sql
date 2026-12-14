CREATE TABLE "Company" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Company" ("id", "name", "slug", "updatedAt")
VALUES (
    '00000000-0000-4000-8000-000000000001',
    'Default Company',
    'default',
    CURRENT_TIMESTAMP
);

ALTER TABLE "User" ADD COLUMN "companyId" UUID;
UPDATE "User"
SET "companyId" = '00000000-0000-4000-8000-000000000001';
ALTER TABLE "User" ALTER COLUMN "companyId" SET NOT NULL;

ALTER TABLE "CompanySettings" ADD COLUMN "companyId" UUID;
UPDATE "CompanySettings"
SET "companyId" = '00000000-0000-4000-8000-000000000001';
ALTER TABLE "CompanySettings" ALTER COLUMN "companyId" SET NOT NULL;

ALTER TABLE "LeaveRequest" ADD COLUMN "companyId" UUID;
UPDATE "LeaveRequest" AS leave_request
SET "companyId" = user_record."companyId"
FROM "User" AS user_record
WHERE leave_request."userId" = user_record."id";
ALTER TABLE "LeaveRequest" ALTER COLUMN "companyId" SET NOT NULL;

CREATE UNIQUE INDEX "Company_slug_key" ON "Company"("slug");
CREATE UNIQUE INDEX "CompanySettings_companyId_key" ON "CompanySettings"("companyId");
CREATE UNIQUE INDEX "User_id_companyId_key" ON "User"("id", "companyId");
CREATE INDEX "User_companyId_role_idx" ON "User"("companyId", "role");
CREATE INDEX "LeaveRequest_companyId_status_idx" ON "LeaveRequest"("companyId", "status");

ALTER TABLE "CompanySettings"
ADD CONSTRAINT "CompanySettings_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "User"
ADD CONSTRAINT "User_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest" DROP CONSTRAINT "LeaveRequest_userId_fkey";
ALTER TABLE "LeaveRequest"
ADD CONSTRAINT "LeaveRequest_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveRequest"
ADD CONSTRAINT "LeaveRequest_userId_companyId_fkey"
FOREIGN KEY ("userId", "companyId") REFERENCES "User"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;
