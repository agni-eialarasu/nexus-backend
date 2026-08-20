import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, WorkItem, WorkItemStatus, WorkItemPriority } from '@prisma/client';

@Injectable()
export class WorkItemsService {
  constructor(private prisma: PrismaService) {}

  private projectAccessWhere(userIds: string[]): Prisma.ProjectWhereInput {
    return {
      OR: [
        { leadUserId: { in: userIds } },
        { managerUserId: { in: userIds } },
        { members: { some: { userId: { in: userIds } } } },
        { resourceAssignments: { some: { userId: { in: userIds } } } },
      ],
    };
  }

  async create(data: Prisma.WorkItemCreateInput): Promise<WorkItem> {
    return this.prisma.workItem.create({
      data,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        Assignee: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
        Reporter: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
      },
    });
  }

  async findAll(filters?: {
    projectId?: string;
    portfolioId?: string;
    assigneeId?: string;
    reporterId?: string;
    status?: WorkItemStatus;
    priority?: WorkItemPriority;
    type?: string;
    userIds?: string[];
  }): Promise<WorkItem[]> {
    const where: Prisma.WorkItemWhereInput = {};

    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.assigneeId) where.assigneeId = filters.assigneeId;
    if (filters?.reporterId) where.reporterId = filters.reporterId;
    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;
    if (filters?.type) where.type = filters.type as any;
    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.Project = this.projectAccessWhere(filters.userIds);
    }

    if (filters?.portfolioId) {
      where.Project = {
        portfolioId: filters.portfolioId,
      };
    }

    return this.prisma.workItem.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        Assignee: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
        Reporter: {
          select: {
            id: true,
            displayName: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<WorkItem> {
    const workItem = await this.prisma.workItem.findUnique({
      where: { id },
      include: {
        Project: true,
        Assignee: true,
        Reporter: true,
      },
    });

    if (!workItem) {
      throw new NotFoundException(`Work item with ID ${id} not found`);
    }

    return workItem;
  }

  async update(id: string, data: Prisma.WorkItemUpdateInput): Promise<WorkItem> {
    try {
      return await this.prisma.workItem.update({
        where: { id },
        data,
        include: {
          Project: true,
          Assignee: true,
          Reporter: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Work item with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<WorkItem> {
    try {
      return await this.prisma.workItem.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Work item with ID ${id} not found`);
    }
  }

  // Get work items grouped by status (Kanban view)
  async getKanbanBoard(projectId: string) {
    const workItems = await this.prisma.workItem.findMany({
      where: { projectId },
      include: {
        Assignee: {
          select: {
            id: true,
            displayName: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Group by status
    const board = workItems.reduce((acc, item) => {
      const status = item.status;
      if (!acc[status]) {
        acc[status] = [];
      }
      acc[status].push(item);
      return acc;
    }, {} as Record<string, WorkItem[]>);

    return board;
  }

  // Get user's assigned work items
  async getUserWorkItems(userId: string, status?: WorkItemStatus) {
    const where: Prisma.WorkItemWhereInput = {
      assigneeId: userId,
    };

    if (status) where.status = status;

    return this.prisma.workItem.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { dueDate: 'asc' },
      ],
    });
  }

  // Get overdue work items
  async getOverdueWorkItems(projectId?: string, portfolioId?: string, userIds?: string[]) {
    const where: Prisma.WorkItemWhereInput = {
      status: { not: 'DONE' },
      dueDate: {
        lt: new Date(),
      },
    };

    if (projectId) where.projectId = projectId;
    if (portfolioId) {
      where.Project = {
        portfolioId,
      };
    }
    if (userIds) {
      if (userIds.length === 0) return [];
      where.Project = {
        ...(where.Project || {}),
        ...this.projectAccessWhere(userIds),
      } as any;
    }

    return this.prisma.workItem.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        Assignee: {
          select: {
            id: true,
            displayName: true,
          },
        },
      },
      orderBy: {
        dueDate: 'asc',
      },
    });
  }

  // Get work item statistics
  async getWorkItemStats(projectId?: string, portfolioId?: string, userIds?: string[]) {
    const where: Prisma.WorkItemWhereInput = {};

    if (projectId) where.projectId = projectId;
    if (portfolioId) {
      where.Project = {
        portfolioId,
      };
    }
    if (userIds) {
      if (userIds.length === 0) {
        return {
          total: 0,
          byStatus: {},
          byPriority: {},
          totalEstimatedHours: 0,
          totalActualHours: 0,
        };
      }
      where.Project = {
        ...(where.Project || {}),
        ...this.projectAccessWhere(userIds),
      } as any;
    }

    const [total, byStatus, byPriority, totalEstimateSeconds, totalSpentSeconds] = await Promise.all([
      this.prisma.workItem.count({ where }),
      this.prisma.workItem.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
      this.prisma.workItem.groupBy({
        by: ['priority'],
        where,
        _count: true,
      }),
      this.prisma.workItem.aggregate({
        where,
        _sum: {
          timeEstimate: true,
        },
      }),
      this.prisma.workItem.aggregate({
        where,
        _sum: {
          timeSpent: true,
        },
      }),
    ]);

    const estimateSeconds = totalEstimateSeconds._sum.timeEstimate || 0;
    const spentSeconds = totalSpentSeconds._sum.timeSpent || 0;

    return {
      total,
      byStatus: byStatus.reduce((acc, item) => {
        acc[item.status] = item._count;
        return acc;
      }, {} as Record<string, number>),
      byPriority: byPriority.reduce((acc, item) => {
        acc[item.priority] = item._count;
        return acc;
      }, {} as Record<string, number>),
      totalEstimatedHours: estimateSeconds / 3600,
      totalActualHours: spentSeconds / 3600,
    };
  }
}
