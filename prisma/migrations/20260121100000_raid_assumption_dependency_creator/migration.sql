-- Allow non-admin users to create/view their own Assumptions + Dependencies
-- by attaching records to a creator user.

ALTER TABLE "Assumption"
ADD COLUMN     "creatorId" TEXT;

ALTER TABLE "Assumption"
ADD CONSTRAINT "Assumption_creatorId_fkey"
FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Assumption_creatorId_idx" ON "Assumption"("creatorId");


ALTER TABLE "Dependency"
ADD COLUMN     "creatorId" TEXT;

ALTER TABLE "Dependency"
ADD CONSTRAINT "Dependency_creatorId_fkey"
FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Dependency_creatorId_idx" ON "Dependency"("creatorId");












