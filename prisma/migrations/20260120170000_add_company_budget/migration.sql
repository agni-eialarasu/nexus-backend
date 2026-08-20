-- CreateTable
CREATE TABLE "CompanyBudget" (
    "id" TEXT NOT NULL,
    "fiscalYear" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "totalBudget" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyBudget_pkey" PRIMARY KEY ("id")
);












