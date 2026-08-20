-- Kanban card assignment history (claim/unclaim) + FK for current assignee

-- CreateEnum
CREATE TYPE "KanbanCardAssignmentAction" AS ENUM ('CLAIM', 'UNCLAIM');

-- CreateTable
CREATE TABLE "KanbanCardAssignmentEvent" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT,
    "action" "KanbanCardAssignmentAction" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KanbanCardAssignmentEvent_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "KanbanCardAssignmentEvent_cardId_idx" ON "KanbanCardAssignmentEvent"("cardId");
CREATE INDEX "KanbanCardAssignmentEvent_userId_idx" ON "KanbanCardAssignmentEvent"("userId");
CREATE INDEX "KanbanCardAssignmentEvent_actorId_idx" ON "KanbanCardAssignmentEvent"("actorId");
CREATE INDEX "KanbanCardAssignmentEvent_createdAt_idx" ON "KanbanCardAssignmentEvent"("createdAt");

-- Foreign keys
ALTER TABLE "KanbanCardAssignmentEvent" ADD CONSTRAINT "KanbanCardAssignmentEvent_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "KanbanCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KanbanCardAssignmentEvent" ADD CONSTRAINT "KanbanCardAssignmentEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KanbanCardAssignmentEvent" ADD CONSTRAINT "KanbanCardAssignmentEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- FK for current assignee on KanbanCard (was previously just a string)
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;












