-- DropForeignKey
ALTER TABLE "ConfluenceComment" DROP CONSTRAINT IF EXISTS "ConfluenceComment_pageId_fkey";
ALTER TABLE "ConfluencePage" DROP CONSTRAINT IF EXISTS "ConfluencePage_spaceId_fkey";
ALTER TABLE "ConfluencePage" DROP CONSTRAINT IF EXISTS "ConfluencePage_parentId_fkey";
ALTER TABLE "ConfluenceSpace" DROP CONSTRAINT IF EXISTS "ConfluenceSpace_tenantId_fkey";
ALTER TABLE "ConfluencePage" DROP CONSTRAINT IF EXISTS "ConfluencePage_tenantId_fkey";
ALTER TABLE "ConfluenceComment" DROP CONSTRAINT IF EXISTS "ConfluenceComment_tenantId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "ConfluenceSpace_spaceKey_key";
DROP INDEX IF EXISTS "ConfluenceSpace_spaceId_key";
DROP INDEX IF EXISTS "ConfluenceSpace_spaceKey_idx";
DROP INDEX IF EXISTS "ConfluenceSpace_spaceId_idx";
DROP INDEX IF EXISTS "ConfluenceSpace_tenantId_idx";
DROP INDEX IF EXISTS "ConfluencePage_pageId_key";
DROP INDEX IF EXISTS "ConfluencePage_pageId_idx";
DROP INDEX IF EXISTS "ConfluencePage_spaceId_idx";
DROP INDEX IF EXISTS "ConfluencePage_parentId_idx";
DROP INDEX IF EXISTS "ConfluencePage_lastModified_idx";
DROP INDEX IF EXISTS "ConfluencePage_tenantId_idx";
DROP INDEX IF EXISTS "ConfluenceComment_commentId_key";
DROP INDEX IF EXISTS "ConfluenceComment_pageId_idx";
DROP INDEX IF EXISTS "ConfluenceComment_createdDate_idx";
DROP INDEX IF EXISTS "ConfluenceComment_tenantId_idx";

-- DropTable
DROP TABLE IF EXISTS "ConfluenceComment";
DROP TABLE IF EXISTS "ConfluencePage";
DROP TABLE IF EXISTS "ConfluenceSpace";

-- DropEnum
DROP TYPE IF EXISTS "ConfluenceSpaceType";

