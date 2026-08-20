-- Ensure all existing timesheet rows have a projectId before enforcing NOT NULL.
-- Default to a deterministic demo project if present, otherwise pick any existing project.
UPDATE "TimesheetEntry"
SET "projectId" = COALESCE(
  (SELECT "id" FROM "Project" WHERE "id" = 'demo_project_ehr' LIMIT 1),
  (SELECT "id" FROM "Project" ORDER BY "createdAt" ASC LIMIT 1)
)
WHERE "projectId" IS NULL;

-- Enforce that time entries must be tied to a project
ALTER TABLE "TimesheetEntry"
ALTER COLUMN "projectId" SET NOT NULL;












