CREATE TABLE "CompanySettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "countryCode" TEXT NOT NULL DEFAULT 'DE',
    "countryName" TEXT NOT NULL DEFAULT 'Germany',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySettings_pkey" PRIMARY KEY ("id")
);
