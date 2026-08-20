import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, KanbanCard } from '@prisma/client';

@Injectable()
export class KanbanCardsService {
  constructor(private prisma: PrismaService) {}

  async getProjectIdForBoard(boardId: string): Promise<string> {
    const b = await this.prisma.board.findUnique({
      where: { id: boardId },
      select: { projectId: true },
    });
    if (!b?.projectId) throw new NotFoundException(`Board ${boardId} not found`);
    return String(b.projectId);
  }

  private normalizeStatus(input?: string | null) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    const u = raw
      .toUpperCase()
      .replace(/\s+/g, '_')
      .replace(/-+/g, '_');
    if (u === 'INPROGRESS') return 'IN_PROGRESS';
    if (u === 'TO_DO') return 'TODO';
    if (u === 'REVIEW') return 'IN_REVIEW';
    if (u === 'IN_REVIEW') return 'IN_REVIEW';
    if (u === 'BACKLOG') return 'BACKLOG';
    if (u === 'TODO') return 'TODO';
    if (u === 'IN_PROGRESS') return 'IN_PROGRESS';
    if (u === 'DONE') return 'DONE';
    if (u === 'ARCHIVED') return 'ARCHIVED';
    return null;
  }

  async create(data: Prisma.KanbanCardCreateInput): Promise<KanbanCard> {
    // Get the highest position in the board+column and add 1
    const highestOrder = await this.prisma.kanbanCard.findFirst({
      where: {
        boardId: (data as any).Board?.connect?.id,
        columnId: (data as any).columnId || (data as any).status || null,
      },
      orderBy: {
        position: 'desc',
      },
    });

    const position = highestOrder ? (highestOrder.position || 0) + 1 : 0;

    return this.prisma.kanbanCard.create({
      data: {
        ...data,
        position,
      },
      include: {
        Board: { select: { id: true, name: true, projectId: true } },
        Assignee: { select: { id: true, email: true, displayName: true } },
      },
    });
  }

  async findAll(params: { projectId?: string; boardId?: string }): Promise<KanbanCard[]> {
    let boardId = params.boardId;

    if (!boardId && params.projectId) {
      const board = await this.prisma.board.findFirst({
        where: { projectId: params.projectId, type: 'KANBAN' },
        select: { id: true },
      });
      boardId = board?.id;
    }

    if (!boardId) return [];

    return this.prisma.kanbanCard.findMany({
      where: { boardId },
      include: {
        Board: { select: { id: true, name: true, projectId: true } },
        Assignee: { select: { id: true, email: true, displayName: true } },
      },
      orderBy: [
        { status: 'asc' },
        { columnId: 'asc' },
        { position: 'asc' },
      ],
    });
  }

  async findOne(id: string): Promise<KanbanCard> {
    const card = await this.prisma.kanbanCard.findUnique({
      where: { id },
      include: {
        Board: { select: { id: true, projectId: true, name: true, type: true } },
        Assignee: { select: { id: true, email: true, displayName: true } },
      },
    });

    if (!card) {
      throw new NotFoundException(`Kanban card with ID ${id} not found`);
    }

    return card;
  }

  async update(id: string, data: Prisma.KanbanCardUpdateInput): Promise<KanbanCard> {
    try {
      return await this.prisma.kanbanCard.update({
        where: { id },
        data,
        include: {
          Board: true,
          Assignee: { select: { id: true, email: true, displayName: true } },
        },
      });
    } catch (error) {
      throw new NotFoundException(`Kanban card with ID ${id} not found`);
    }
  }

  /**
   * Claim a kanban card for a user. Only allowed when unassigned, already assigned to the same user,
   * or when the caller is an admin (admin can re-assign).
   *
   * History is kept in KanbanCardAssignmentEvent.
   */
  async claim(cardId: string, assigneeUserId: string, actorUserId: string, isAdmin = false): Promise<KanbanCard> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.kanbanCard.findUnique({
        where: { id: cardId },
        select: { id: true, assigneeId: true },
      });
      if (!existing) throw new NotFoundException(`Kanban card with ID ${cardId} not found`);

      // If someone else already owns it, non-admins can't take it.
      if (existing.assigneeId && existing.assigneeId !== assigneeUserId && !isAdmin) {
        throw new ForbiddenException('Task is already claimed');
      }

      // No-op if already assigned to this user (idempotent).
      if (existing.assigneeId === assigneeUserId) {
        return tx.kanbanCard.findUniqueOrThrow({
          where: { id: cardId },
          include: {
            Board: { select: { id: true, projectId: true, name: true, type: true } },
            Assignee: { select: { id: true, email: true, displayName: true } },
          },
        });
      }

      await tx.kanbanCard.update({
        where: { id: cardId },
        data: { assigneeId: assigneeUserId },
      });

      await tx.kanbanCardAssignmentEvent.create({
        data: {
          cardId,
          userId: assigneeUserId,
          actorId: actorUserId || null,
          action: 'CLAIM',
        } as any,
      });

      return tx.kanbanCard.findUniqueOrThrow({
        where: { id: cardId },
        include: {
          Board: { select: { id: true, projectId: true, name: true, type: true } },
          Assignee: { select: { id: true, email: true, displayName: true } },
        },
      });
    });
  }

  /**
   * Unclaim a kanban card. Only allowed when the card is currently assigned to the user,
   * or when the caller is an admin (admin can unassign others).
   *
   * History is kept in KanbanCardAssignmentEvent.
   */
  async unclaim(cardId: string, assigneeUserId: string, actorUserId: string, isAdmin = false): Promise<KanbanCard> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.kanbanCard.findUnique({
        where: { id: cardId },
        select: { id: true, assigneeId: true },
      });
      if (!existing) throw new NotFoundException(`Kanban card with ID ${cardId} not found`);

      // If it's unassigned already, treat as idempotent no-op.
      if (!existing.assigneeId) {
        return tx.kanbanCard.findUniqueOrThrow({
          where: { id: cardId },
          include: {
            Board: { select: { id: true, projectId: true, name: true, type: true } },
            Assignee: { select: { id: true, email: true, displayName: true } },
          },
        });
      }

      // Non-admins can only unassign themselves.
      if (existing.assigneeId !== assigneeUserId && !isAdmin) {
        throw new ForbiddenException('You can only unclaim tasks you own');
      }

      const affectedAssigneeId = existing.assigneeId;

      await tx.kanbanCard.update({
        where: { id: cardId },
        data: { assigneeId: null },
      });

      await tx.kanbanCardAssignmentEvent.create({
        data: {
          cardId,
          userId: affectedAssigneeId,
          actorId: actorUserId || null,
          action: 'UNCLAIM',
        } as any,
      });

      return tx.kanbanCard.findUniqueOrThrow({
        where: { id: cardId },
        include: {
          Board: { select: { id: true, projectId: true, name: true, type: true } },
          Assignee: { select: { id: true, email: true, displayName: true } },
        },
      });
    });
  }

  async remove(id: string): Promise<KanbanCard> {
    try {
      return await this.prisma.kanbanCard.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Kanban card with ID ${id} not found`);
    }
  }

  // Move card to a different column and/or position
  async moveCard(
    id: string,
    newColumn: string,
    newPosition: number,
  ): Promise<KanbanCard> {
    const card = await this.findOne(id);
    const boardId = (card as any).boardId;
    const oldColumnId = (card as any).columnId || null;
    const newColumnId = newColumn || null;
    const nextStatus = this.normalizeStatus(newColumnId) || null;

    // If moving to a different columnId, compact old column positions
    if (oldColumnId !== newColumnId) {
      await this.prisma.kanbanCard.updateMany({
        where: {
          boardId,
          columnId: oldColumnId,
          position: { gt: (card as any).position },
        },
        data: { position: { decrement: 1 } },
      });

      // Make space in new column positions
      await this.prisma.kanbanCard.updateMany({
        where: {
          boardId,
          columnId: newColumnId,
          position: { gte: newPosition },
        },
        data: { position: { increment: 1 } },
      });
    } else {
      // Moving within same columnId
      const currentPos = (card as any).position || 0;
      if (newPosition > currentPos) {
        await this.prisma.kanbanCard.updateMany({
          where: { boardId, columnId: oldColumnId, position: { gt: currentPos, lte: newPosition } },
          data: { position: { decrement: 1 } },
        });
      } else if (newPosition < currentPos) {
        await this.prisma.kanbanCard.updateMany({
          where: { boardId, columnId: oldColumnId, position: { gte: newPosition, lt: currentPos } },
          data: { position: { increment: 1 } },
        });
      }
    }

    // Update the card
    return this.update(id, {
      columnId: newColumnId,
      position: newPosition,
      ...(nextStatus ? { status: nextStatus as any } : {}),
    });
  }

  // Get kanban board organized by columns
  async getBoard(projectId: string) {
    const cards = await this.findAll({ projectId });

    // Group by columnId (fallback to status if unset)
    const board = cards.reduce((acc, card) => {
      const key = (card as any).columnId || (card as any).status;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(card);
      return acc;
    }, {} as Record<string, KanbanCard[]>);

    return board;
  }
}
