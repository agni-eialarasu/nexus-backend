/*
  Warnings:

  - Added the required column `tenantId` to the `ActivityLog` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ApprovalRequest` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Assumption` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Board` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `CapacityPlan` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Comment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `CompanyBudget` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ConfluenceComment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ConfluencePage` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ConfluenceSpace` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Contribution` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ContributionMember` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Dashboard` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `DashboardWidget` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Dependency` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Discussion` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `DiscussionPost` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Integration` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Issue` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `KanbanCard` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `KanbanCardAssignmentEvent` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `KeyResult` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Milestone` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Notification` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Objective` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Portfolio` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `PortfolioMember` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `PortfolioStrategicCategory` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Project` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ProjectFinancial` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ProjectMember` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ProjectTemplate` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Request` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `ResourceAssignment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Risk` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Roadmap` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `RoadmapItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `SlackChannel` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `SlackChannelMember` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `SlackMessage` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `SlackUser` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `StrategicCategory` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `Strategy` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `TimesheetEntry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `User` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `WorkItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `WorkItemAssignment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `WorkItemLink` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tenantId` to the `WorkItemTransition` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ActivityLog" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ApprovalRequest" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Assumption" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Board" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "CapacityPlan" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "CompanyBudget" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ConfluenceComment" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ConfluencePage" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ConfluenceSpace" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Contribution" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ContributionMember" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Dashboard" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "DashboardWidget" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Dependency" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Discussion" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "DiscussionPost" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Integration" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "KanbanCard" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "KanbanCardAssignmentEvent" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "KeyResult" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Milestone" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Objective" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Portfolio" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PortfolioMember" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PortfolioStrategicCategory" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ProjectFinancial" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ProjectMember" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ProjectTemplate" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Request" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ResourceAssignment" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Risk" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Roadmap" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "RoadmapItem" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "SlackChannel" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "SlackChannelMember" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "SlackMessage" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "SlackUser" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "StrategicCategory" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Strategy" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "TimesheetEntry" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WorkItem" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WorkItemAssignment" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WorkItemLink" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WorkItemTransition" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE INDEX "Tenant_slug_idx" ON "Tenant"("slug");

-- CreateIndex
CREATE INDEX "ActivityLog_tenantId_idx" ON "ActivityLog"("tenantId");

-- CreateIndex
CREATE INDEX "ApprovalRequest_tenantId_idx" ON "ApprovalRequest"("tenantId");

-- CreateIndex
CREATE INDEX "Assumption_tenantId_idx" ON "Assumption"("tenantId");

-- CreateIndex
CREATE INDEX "Board_tenantId_idx" ON "Board"("tenantId");

-- CreateIndex
CREATE INDEX "CapacityPlan_tenantId_idx" ON "CapacityPlan"("tenantId");

-- CreateIndex
CREATE INDEX "Comment_tenantId_idx" ON "Comment"("tenantId");

-- CreateIndex
CREATE INDEX "CompanyBudget_tenantId_idx" ON "CompanyBudget"("tenantId");

-- CreateIndex
CREATE INDEX "ConfluenceComment_tenantId_idx" ON "ConfluenceComment"("tenantId");

-- CreateIndex
CREATE INDEX "ConfluencePage_tenantId_idx" ON "ConfluencePage"("tenantId");

-- CreateIndex
CREATE INDEX "ConfluenceSpace_tenantId_idx" ON "ConfluenceSpace"("tenantId");

-- CreateIndex
CREATE INDEX "Contribution_tenantId_idx" ON "Contribution"("tenantId");

-- CreateIndex
CREATE INDEX "ContributionMember_tenantId_idx" ON "ContributionMember"("tenantId");

-- CreateIndex
CREATE INDEX "Dashboard_tenantId_idx" ON "Dashboard"("tenantId");

-- CreateIndex
CREATE INDEX "DashboardWidget_tenantId_idx" ON "DashboardWidget"("tenantId");

-- CreateIndex
CREATE INDEX "Dependency_tenantId_idx" ON "Dependency"("tenantId");

-- CreateIndex
CREATE INDEX "Discussion_tenantId_idx" ON "Discussion"("tenantId");

-- CreateIndex
CREATE INDEX "DiscussionPost_tenantId_idx" ON "DiscussionPost"("tenantId");

-- CreateIndex
CREATE INDEX "Integration_tenantId_idx" ON "Integration"("tenantId");

-- CreateIndex
CREATE INDEX "Issue_tenantId_idx" ON "Issue"("tenantId");

-- CreateIndex
CREATE INDEX "KanbanCard_tenantId_idx" ON "KanbanCard"("tenantId");

-- CreateIndex
CREATE INDEX "KanbanCardAssignmentEvent_tenantId_idx" ON "KanbanCardAssignmentEvent"("tenantId");

-- CreateIndex
CREATE INDEX "KeyResult_tenantId_idx" ON "KeyResult"("tenantId");

-- CreateIndex
CREATE INDEX "Milestone_tenantId_idx" ON "Milestone"("tenantId");

-- CreateIndex
CREATE INDEX "Notification_tenantId_idx" ON "Notification"("tenantId");

-- CreateIndex
CREATE INDEX "Objective_tenantId_idx" ON "Objective"("tenantId");

-- CreateIndex
CREATE INDEX "Portfolio_tenantId_idx" ON "Portfolio"("tenantId");

-- CreateIndex
CREATE INDEX "PortfolioMember_tenantId_idx" ON "PortfolioMember"("tenantId");

-- CreateIndex
CREATE INDEX "PortfolioStrategicCategory_tenantId_idx" ON "PortfolioStrategicCategory"("tenantId");

-- CreateIndex
CREATE INDEX "Project_tenantId_idx" ON "Project"("tenantId");

-- CreateIndex
CREATE INDEX "ProjectFinancial_tenantId_idx" ON "ProjectFinancial"("tenantId");

-- CreateIndex
CREATE INDEX "ProjectMember_tenantId_idx" ON "ProjectMember"("tenantId");

-- CreateIndex
CREATE INDEX "ProjectTemplate_tenantId_idx" ON "ProjectTemplate"("tenantId");

-- CreateIndex
CREATE INDEX "Request_tenantId_idx" ON "Request"("tenantId");

-- CreateIndex
CREATE INDEX "ResourceAssignment_tenantId_idx" ON "ResourceAssignment"("tenantId");

-- CreateIndex
CREATE INDEX "Risk_tenantId_idx" ON "Risk"("tenantId");

-- CreateIndex
CREATE INDEX "Roadmap_tenantId_idx" ON "Roadmap"("tenantId");

-- CreateIndex
CREATE INDEX "RoadmapItem_tenantId_idx" ON "RoadmapItem"("tenantId");

-- CreateIndex
CREATE INDEX "SlackChannel_tenantId_idx" ON "SlackChannel"("tenantId");

-- CreateIndex
CREATE INDEX "SlackChannelMember_tenantId_idx" ON "SlackChannelMember"("tenantId");

-- CreateIndex
CREATE INDEX "SlackMessage_tenantId_idx" ON "SlackMessage"("tenantId");

-- CreateIndex
CREATE INDEX "SlackUser_tenantId_idx" ON "SlackUser"("tenantId");

-- CreateIndex
CREATE INDEX "StrategicCategory_tenantId_idx" ON "StrategicCategory"("tenantId");

-- CreateIndex
CREATE INDEX "Strategy_tenantId_idx" ON "Strategy"("tenantId");

-- CreateIndex
CREATE INDEX "TimesheetEntry_tenantId_idx" ON "TimesheetEntry"("tenantId");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE INDEX "WorkItem_tenantId_idx" ON "WorkItem"("tenantId");

-- CreateIndex
CREATE INDEX "WorkItemAssignment_tenantId_idx" ON "WorkItemAssignment"("tenantId");

-- CreateIndex
CREATE INDEX "WorkItemLink_tenantId_idx" ON "WorkItemLink"("tenantId");

-- CreateIndex
CREATE INDEX "WorkItemTransition_tenantId_idx" ON "WorkItemTransition"("tenantId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Portfolio" ADD CONSTRAINT "Portfolio_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioMember" ADD CONSTRAINT "PortfolioMember_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StrategicCategory" ADD CONSTRAINT "StrategicCategory_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioStrategicCategory" ADD CONSTRAINT "PortfolioStrategicCategory_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Strategy" ADD CONSTRAINT "Strategy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkItem" ADD CONSTRAINT "WorkItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkItemAssignment" ADD CONSTRAINT "WorkItemAssignment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkItemTransition" ADD CONSTRAINT "WorkItemTransition_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkItemLink" ADD CONSTRAINT "WorkItemLink_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Board" ADD CONSTRAINT "Board_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectFinancial" ADD CONSTRAINT "ProjectFinancial_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Risk" ADD CONSTRAINT "Risk_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assumption" ADD CONSTRAINT "Assumption_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dependency" ADD CONSTRAINT "Dependency_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Milestone" ADD CONSTRAINT "Milestone_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAssignment" ADD CONSTRAINT "ResourceAssignment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapacityPlan" ADD CONSTRAINT "CapacityPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalRequest" ADD CONSTRAINT "ApprovalRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Objective" ADD CONSTRAINT "Objective_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KeyResult" ADD CONSTRAINT "KeyResult_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionMember" ADD CONSTRAINT "ContributionMember_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapItem" ADD CONSTRAINT "RoadmapItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KanbanCardAssignmentEvent" ADD CONSTRAINT "KanbanCardAssignmentEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimesheetEntry" ADD CONSTRAINT "TimesheetEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Discussion" ADD CONSTRAINT "Discussion_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscussionPost" ADD CONSTRAINT "DiscussionPost_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectTemplate" ADD CONSTRAINT "ProjectTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dashboard" ADD CONSTRAINT "Dashboard_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DashboardWidget" ADD CONSTRAINT "DashboardWidget_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackChannel" ADD CONSTRAINT "SlackChannel_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackChannelMember" ADD CONSTRAINT "SlackChannelMember_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackUser" ADD CONSTRAINT "SlackUser_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackMessage" ADD CONSTRAINT "SlackMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfluenceSpace" ADD CONSTRAINT "ConfluenceSpace_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfluencePage" ADD CONSTRAINT "ConfluencePage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfluenceComment" ADD CONSTRAINT "ConfluenceComment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Integration" ADD CONSTRAINT "Integration_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyBudget" ADD CONSTRAINT "CompanyBudget_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
