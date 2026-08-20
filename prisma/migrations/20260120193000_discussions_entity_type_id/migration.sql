-- Add generic discussion attachment for discussions on any page/entity
ALTER TABLE "Discussion"
ADD COLUMN     "entityType" TEXT,
ADD COLUMN     "entityId" TEXT;

-- Query index
CREATE INDEX "Discussion_entityType_entityId_idx" ON "Discussion"("entityType", "entityId");

-- Prevent duplicates for the same entity/title
CREATE UNIQUE INDEX "Discussion_entityType_entityId_title_key" ON "Discussion"("entityType", "entityId", "title");


