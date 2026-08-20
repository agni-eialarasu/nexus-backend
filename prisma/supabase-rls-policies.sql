-- ============================================
-- Supabase Row Level Security (RLS) Policies
-- ============================================
--
-- This file enforces tenant isolation at the database level using RLS.
-- Run this in your Supabase SQL Editor after migrating your schema.
--
-- IMPORTANT: This app uses Azure AD auth via NestJS (NOT Supabase Auth),
-- so we use the session variable `app.current_tenant_id` set per-transaction
-- by the NestJS backend. The `postgres` superuser bypasses RLS, so we
-- create a non-superuser role `app_backend` that the backend switches to
-- within each transaction.
-- ============================================

-- ============================================
-- Step 1: Create app_backend role
-- ============================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_backend') THEN
    CREATE ROLE app_backend NOLOGIN;
  END IF;
END
$$;

-- Grant usage on the public schema
GRANT USAGE ON SCHEMA public TO app_backend;

-- Grant DML on all existing tables in public
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_backend;

-- Grant DML on future tables too
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_backend;

-- Grant usage on sequences (for auto-generated IDs if any)
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_backend;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO app_backend;

-- ============================================
-- Step 2: Helper Function
-- ============================================

-- Reads tenant ID from session variable set by NestJS per-transaction.
-- The second parameter `true` means return NULL instead of error if not set.
CREATE OR REPLACE FUNCTION get_current_tenant_id()
RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('app.current_tenant_id', true);
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================
-- Step 3: Enable RLS on All Tables
-- ============================================

ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Project" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Portfolio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PortfolioMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkItemAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Board" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KanbanCard" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Risk" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Issue" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Assumption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Dependency" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Milestone" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Request" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Objective" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KeyResult" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Roadmap" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RoadmapItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TimesheetEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Discussion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DiscussionPost" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Dashboard" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DashboardWidget" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Integration" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CompanyBudget" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ActivityLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StrategicCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PortfolioStrategicCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Strategy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Contribution" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ContributionMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ResourceAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CapacityPlan" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProjectFinancial" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkItemTransition" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkItemLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KanbanCardAssignmentEvent" ENABLE ROW LEVEL SECURITY;

-- Force RLS for table owners too (so even the table owner is subject to RLS)
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Project" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ProjectMember" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Portfolio" FORCE ROW LEVEL SECURITY;
ALTER TABLE "PortfolioMember" FORCE ROW LEVEL SECURITY;
ALTER TABLE "WorkItem" FORCE ROW LEVEL SECURITY;
ALTER TABLE "WorkItemAssignment" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Board" FORCE ROW LEVEL SECURITY;
ALTER TABLE "KanbanCard" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Risk" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Issue" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Assumption" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Dependency" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Milestone" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Request" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalRequest" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Objective" FORCE ROW LEVEL SECURITY;
ALTER TABLE "KeyResult" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Roadmap" FORCE ROW LEVEL SECURITY;
ALTER TABLE "RoadmapItem" FORCE ROW LEVEL SECURITY;
ALTER TABLE "TimesheetEntry" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Discussion" FORCE ROW LEVEL SECURITY;
ALTER TABLE "DiscussionPost" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ProjectTemplate" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Notification" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Dashboard" FORCE ROW LEVEL SECURITY;
ALTER TABLE "DashboardWidget" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Integration" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CompanyBudget" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Comment" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ActivityLog" FORCE ROW LEVEL SECURITY;
ALTER TABLE "StrategicCategory" FORCE ROW LEVEL SECURITY;
ALTER TABLE "PortfolioStrategicCategory" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Strategy" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Contribution" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ContributionMember" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ResourceAssignment" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CapacityPlan" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ProjectFinancial" FORCE ROW LEVEL SECURITY;
ALTER TABLE "WorkItemTransition" FORCE ROW LEVEL SECURITY;
ALTER TABLE "WorkItemLink" FORCE ROW LEVEL SECURITY;
ALTER TABLE "KanbanCardAssignmentEvent" FORCE ROW LEVEL SECURITY;

-- ============================================
-- Step 4: Tenant Table Policies
-- ============================================
-- The backend needs to look up tenants before tenant context is set
-- (e.g. during login/tenant resolution), so allow full access for app_backend.

CREATE POLICY "tenant_full_access" ON "Tenant"
  FOR ALL
  TO app_backend
  USING (true)
  WITH CHECK (true);

-- ============================================
-- Step 5: Tenant Isolation Policies
-- ============================================
-- All tenant-scoped tables use "tenantId" (camelCase, quoted) as the column name.
-- Prisma generates camelCase column names by default.

-- User
CREATE POLICY "user_tenant_isolation" ON "User"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Project
CREATE POLICY "project_tenant_isolation" ON "Project"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ProjectMember
CREATE POLICY "projectmember_tenant_isolation" ON "ProjectMember"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Portfolio
CREATE POLICY "portfolio_tenant_isolation" ON "Portfolio"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- PortfolioMember
CREATE POLICY "portfoliomember_tenant_isolation" ON "PortfolioMember"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- WorkItem
CREATE POLICY "workitem_tenant_isolation" ON "WorkItem"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- WorkItemAssignment
CREATE POLICY "workitemassignment_tenant_isolation" ON "WorkItemAssignment"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Board
CREATE POLICY "board_tenant_isolation" ON "Board"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- KanbanCard
CREATE POLICY "kanbancard_tenant_isolation" ON "KanbanCard"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Risk
CREATE POLICY "risk_tenant_isolation" ON "Risk"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Issue
CREATE POLICY "issue_tenant_isolation" ON "Issue"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Assumption
CREATE POLICY "assumption_tenant_isolation" ON "Assumption"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Dependency
CREATE POLICY "dependency_tenant_isolation" ON "Dependency"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Milestone
CREATE POLICY "milestone_tenant_isolation" ON "Milestone"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Request
CREATE POLICY "request_tenant_isolation" ON "Request"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ApprovalRequest
CREATE POLICY "approvalrequest_tenant_isolation" ON "ApprovalRequest"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Objective
CREATE POLICY "objective_tenant_isolation" ON "Objective"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- KeyResult
CREATE POLICY "keyresult_tenant_isolation" ON "KeyResult"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Roadmap
CREATE POLICY "roadmap_tenant_isolation" ON "Roadmap"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- RoadmapItem
CREATE POLICY "roadmapitem_tenant_isolation" ON "RoadmapItem"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- TimesheetEntry
CREATE POLICY "timesheetentry_tenant_isolation" ON "TimesheetEntry"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Discussion
CREATE POLICY "discussion_tenant_isolation" ON "Discussion"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- DiscussionPost
CREATE POLICY "discussionpost_tenant_isolation" ON "DiscussionPost"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ProjectTemplate
CREATE POLICY "projecttemplate_tenant_isolation" ON "ProjectTemplate"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Notification
CREATE POLICY "notification_tenant_isolation" ON "Notification"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Dashboard
CREATE POLICY "dashboard_tenant_isolation" ON "Dashboard"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- DashboardWidget
CREATE POLICY "dashboardwidget_tenant_isolation" ON "DashboardWidget"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Integration
CREATE POLICY "integration_tenant_isolation" ON "Integration"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- CompanyBudget
CREATE POLICY "companybudget_tenant_isolation" ON "CompanyBudget"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Comment
CREATE POLICY "comment_tenant_isolation" ON "Comment"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ActivityLog
CREATE POLICY "activitylog_tenant_isolation" ON "ActivityLog"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- StrategicCategory
CREATE POLICY "strategiccategory_tenant_isolation" ON "StrategicCategory"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- PortfolioStrategicCategory
CREATE POLICY "portfoliostrategiccategory_tenant_isolation" ON "PortfolioStrategicCategory"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Strategy
CREATE POLICY "strategy_tenant_isolation" ON "Strategy"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- Contribution
CREATE POLICY "contribution_tenant_isolation" ON "Contribution"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ContributionMember
CREATE POLICY "contributionmember_tenant_isolation" ON "ContributionMember"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ResourceAssignment
CREATE POLICY "resourceassignment_tenant_isolation" ON "ResourceAssignment"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- CapacityPlan
CREATE POLICY "capacityplan_tenant_isolation" ON "CapacityPlan"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ProjectFinancial
CREATE POLICY "projectfinancial_tenant_isolation" ON "ProjectFinancial"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- WorkItemTransition
CREATE POLICY "workitemtransition_tenant_isolation" ON "WorkItemTransition"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- WorkItemLink
CREATE POLICY "workitemlink_tenant_isolation" ON "WorkItemLink"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- KanbanCardAssignmentEvent
CREATE POLICY "kanbancardassignmentevent_tenant_isolation" ON "KanbanCardAssignmentEvent"
  FOR ALL TO app_backend
  USING ("tenantId" = get_current_tenant_id())
  WITH CHECK ("tenantId" = get_current_tenant_id());

-- ============================================
-- Performance Indexes
-- ============================================
-- Add indexes on tenantId columns for better query performance

CREATE INDEX IF NOT EXISTS idx_user_tenant_id ON "User"("tenantId");
CREATE INDEX IF NOT EXISTS idx_project_tenant_id ON "Project"("tenantId");
CREATE INDEX IF NOT EXISTS idx_projectmember_tenant_id ON "ProjectMember"("tenantId");
CREATE INDEX IF NOT EXISTS idx_portfolio_tenant_id ON "Portfolio"("tenantId");
CREATE INDEX IF NOT EXISTS idx_portfoliomember_tenant_id ON "PortfolioMember"("tenantId");
CREATE INDEX IF NOT EXISTS idx_workitem_tenant_id ON "WorkItem"("tenantId");
CREATE INDEX IF NOT EXISTS idx_workitemassignment_tenant_id ON "WorkItemAssignment"("tenantId");
CREATE INDEX IF NOT EXISTS idx_board_tenant_id ON "Board"("tenantId");
CREATE INDEX IF NOT EXISTS idx_kanbancard_tenant_id ON "KanbanCard"("tenantId");
CREATE INDEX IF NOT EXISTS idx_risk_tenant_id ON "Risk"("tenantId");
CREATE INDEX IF NOT EXISTS idx_issue_tenant_id ON "Issue"("tenantId");
CREATE INDEX IF NOT EXISTS idx_assumption_tenant_id ON "Assumption"("tenantId");
CREATE INDEX IF NOT EXISTS idx_dependency_tenant_id ON "Dependency"("tenantId");
CREATE INDEX IF NOT EXISTS idx_milestone_tenant_id ON "Milestone"("tenantId");
CREATE INDEX IF NOT EXISTS idx_request_tenant_id ON "Request"("tenantId");
CREATE INDEX IF NOT EXISTS idx_approvalrequest_tenant_id ON "ApprovalRequest"("tenantId");
CREATE INDEX IF NOT EXISTS idx_objective_tenant_id ON "Objective"("tenantId");
CREATE INDEX IF NOT EXISTS idx_keyresult_tenant_id ON "KeyResult"("tenantId");
CREATE INDEX IF NOT EXISTS idx_roadmap_tenant_id ON "Roadmap"("tenantId");
CREATE INDEX IF NOT EXISTS idx_roadmapitem_tenant_id ON "RoadmapItem"("tenantId");
CREATE INDEX IF NOT EXISTS idx_timesheetentry_tenant_id ON "TimesheetEntry"("tenantId");
CREATE INDEX IF NOT EXISTS idx_discussion_tenant_id ON "Discussion"("tenantId");
CREATE INDEX IF NOT EXISTS idx_discussionpost_tenant_id ON "DiscussionPost"("tenantId");
CREATE INDEX IF NOT EXISTS idx_projecttemplate_tenant_id ON "ProjectTemplate"("tenantId");
CREATE INDEX IF NOT EXISTS idx_notification_tenant_id ON "Notification"("tenantId");
CREATE INDEX IF NOT EXISTS idx_dashboard_tenant_id ON "Dashboard"("tenantId");
CREATE INDEX IF NOT EXISTS idx_dashboardwidget_tenant_id ON "DashboardWidget"("tenantId");
CREATE INDEX IF NOT EXISTS idx_integration_tenant_id ON "Integration"("tenantId");
CREATE INDEX IF NOT EXISTS idx_companybudget_tenant_id ON "CompanyBudget"("tenantId");
CREATE INDEX IF NOT EXISTS idx_comment_tenant_id ON "Comment"("tenantId");
CREATE INDEX IF NOT EXISTS idx_activitylog_tenant_id ON "ActivityLog"("tenantId");
CREATE INDEX IF NOT EXISTS idx_strategiccategory_tenant_id ON "StrategicCategory"("tenantId");
CREATE INDEX IF NOT EXISTS idx_portfoliostrategiccategory_tenant_id ON "PortfolioStrategicCategory"("tenantId");
CREATE INDEX IF NOT EXISTS idx_strategy_tenant_id ON "Strategy"("tenantId");
CREATE INDEX IF NOT EXISTS idx_contribution_tenant_id ON "Contribution"("tenantId");
CREATE INDEX IF NOT EXISTS idx_contributionmember_tenant_id ON "ContributionMember"("tenantId");
CREATE INDEX IF NOT EXISTS idx_resourceassignment_tenant_id ON "ResourceAssignment"("tenantId");
CREATE INDEX IF NOT EXISTS idx_capacityplan_tenant_id ON "CapacityPlan"("tenantId");
CREATE INDEX IF NOT EXISTS idx_projectfinancial_tenant_id ON "ProjectFinancial"("tenantId");
CREATE INDEX IF NOT EXISTS idx_workitemtransition_tenant_id ON "WorkItemTransition"("tenantId");
CREATE INDEX IF NOT EXISTS idx_workitemlink_tenant_id ON "WorkItemLink"("tenantId");
CREATE INDEX IF NOT EXISTS idx_kanbancardassignmentevent_tenant_id ON "KanbanCardAssignmentEvent"("tenantId");

-- ============================================
-- Notes
-- ============================================
--
-- HOW IT WORKS:
-- 1. The NestJS backend connects as `postgres` (superuser) via Supabase pooler
-- 2. For each request, PrismaService wraps queries in a transaction that:
--    a. SET LOCAL role = 'app_backend'  (non-superuser, subject to RLS)
--    b. SET LOCAL app.current_tenant_id = '<tenantId>'
--    c. Executes the actual Prisma query
--    d. Transaction ends → role and setting are automatically reset
-- 3. `FORCE ROW LEVEL SECURITY` ensures RLS applies even to the table owner
-- 4. The `postgres` superuser still bypasses RLS when not switching roles
--    (this is correct for migrations and seed scripts)
--
-- BEFORE RUNNING:
-- 1. Drop existing policies first if re-running:
--    SELECT format('DROP POLICY IF EXISTS %I ON %I;', polname, relname)
--    FROM pg_policies WHERE schemaname = 'public';
-- 2. Run this entire file in Supabase SQL Editor
-- 3. Test with the NestJS backend to verify tenant isolation works
