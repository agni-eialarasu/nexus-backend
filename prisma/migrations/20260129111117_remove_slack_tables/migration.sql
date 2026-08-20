-- DropForeignKey
ALTER TABLE "SlackChannelMember" DROP CONSTRAINT IF EXISTS "SlackChannelMember_channelId_fkey";
ALTER TABLE "SlackChannelMember" DROP CONSTRAINT IF EXISTS "SlackChannelMember_userId_fkey";
ALTER TABLE "SlackMessage" DROP CONSTRAINT IF EXISTS "SlackMessage_channelId_fkey";
ALTER TABLE "SlackMessage" DROP CONSTRAINT IF EXISTS "SlackMessage_userId_fkey";
ALTER TABLE "SlackChannel" DROP CONSTRAINT IF EXISTS "SlackChannel_tenantId_fkey";
ALTER TABLE "SlackChannelMember" DROP CONSTRAINT IF EXISTS "SlackChannelMember_tenantId_fkey";
ALTER TABLE "SlackUser" DROP CONSTRAINT IF EXISTS "SlackUser_tenantId_fkey";
ALTER TABLE "SlackMessage" DROP CONSTRAINT IF EXISTS "SlackMessage_tenantId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "SlackChannel_slackId_key";
DROP INDEX IF EXISTS "SlackChannel_slackId_idx";
DROP INDEX IF EXISTS "SlackChannel_name_idx";
DROP INDEX IF EXISTS "SlackChannel_type_idx";
DROP INDEX IF EXISTS "SlackChannel_tenantId_idx";
DROP INDEX IF EXISTS "SlackChannelMember_channelId_idx";
DROP INDEX IF EXISTS "SlackChannelMember_userId_idx";
DROP INDEX IF EXISTS "SlackChannelMember_channelId_userId_key";
DROP INDEX IF EXISTS "SlackChannelMember_tenantId_idx";
DROP INDEX IF EXISTS "SlackUser_slackId_key";
DROP INDEX IF EXISTS "SlackUser_slackId_idx";
DROP INDEX IF EXISTS "SlackUser_email_idx";
DROP INDEX IF EXISTS "SlackUser_username_idx";
DROP INDEX IF EXISTS "SlackUser_tenantId_idx";
DROP INDEX IF EXISTS "SlackMessage_slackTs_key";
DROP INDEX IF EXISTS "SlackMessage_channelId_createdAt_idx";
DROP INDEX IF EXISTS "SlackMessage_slackTs_idx";
DROP INDEX IF EXISTS "SlackMessage_threadTs_idx";
DROP INDEX IF EXISTS "SlackMessage_tenantId_idx";

-- DropTable
DROP TABLE IF EXISTS "SlackMessage";
DROP TABLE IF EXISTS "SlackChannelMember";
DROP TABLE IF EXISTS "SlackChannel";
DROP TABLE IF EXISTS "SlackUser";

-- DropEnum
DROP TYPE IF EXISTS "SlackChannelType";

