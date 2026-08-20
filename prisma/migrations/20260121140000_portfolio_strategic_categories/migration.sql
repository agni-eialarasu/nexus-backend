-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "strategicCategoryId" TEXT;

-- CreateTable
CREATE TABLE "PortfolioStrategicCategory" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "strategicCategoryId" TEXT NOT NULL,

    CONSTRAINT "PortfolioStrategicCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PortfolioStrategicCategory_portfolioId_idx" ON "PortfolioStrategicCategory"("portfolioId");

-- CreateIndex
CREATE INDEX "PortfolioStrategicCategory_strategicCategoryId_idx" ON "PortfolioStrategicCategory"("strategicCategoryId");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioStrategicCategory_portfolioId_strategicCategoryId_key" ON "PortfolioStrategicCategory"("portfolioId", "strategicCategoryId");

-- CreateIndex
CREATE INDEX "Request_strategicCategoryId_idx" ON "Request"("strategicCategoryId");

-- AddForeignKey
ALTER TABLE "PortfolioStrategicCategory" ADD CONSTRAINT "PortfolioStrategicCategory_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioStrategicCategory" ADD CONSTRAINT "PortfolioStrategicCategory_strategicCategoryId_fkey" FOREIGN KEY ("strategicCategoryId") REFERENCES "StrategicCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_strategicCategoryId_fkey" FOREIGN KEY ("strategicCategoryId") REFERENCES "StrategicCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;


