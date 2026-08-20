-- Drop old unique constraints on email and username (they were globally unique)
-- Note: PostgreSQL uses DROP INDEX for unique indexes, not DROP CONSTRAINT
DROP INDEX IF EXISTS "User_email_key";
DROP INDEX IF EXISTS "User_username_key";

-- Also try dropping as constraint (in case it was created as a constraint)
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_email_key";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_username_key";

-- Create new composite unique constraints (tenant-scoped)
-- Prisma uses CREATE UNIQUE INDEX for @@unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "User_tenantId_email_key" ON "User"("tenantId", "email");
CREATE UNIQUE INDEX IF NOT EXISTS "User_tenantId_username_key" ON "User"("tenantId", "username");

