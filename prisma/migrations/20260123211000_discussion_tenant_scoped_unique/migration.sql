-- Drop old unique constraint on Discussion (entityType, entityId, title)
DROP INDEX IF EXISTS "Discussion_entityType_entityId_title_key" CASCADE;
ALTER TABLE "Discussion" DROP CONSTRAINT IF EXISTS "Discussion_entityType_entityId_title_key" CASCADE;

-- Create new composite unique constraint (tenant-scoped)
CREATE UNIQUE INDEX IF NOT EXISTS "Discussion_tenantId_entityType_entityId_title_key" ON "Discussion"("tenantId", "entityType", "entityId", "title");

