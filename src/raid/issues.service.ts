import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Issue, IssueStatus, IssuePriority } from '@prisma/client';

@Injectable()
export class IssuesService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.IssueCreateInput): Promise<Issue> {
    return this.prisma.issue.create({
      data,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        Owner: {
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
    status?: IssueStatus;
    priority?: IssuePriority;
    userId?: string; // if set, only return issues owned/created by this user
    userIds?: string[];
  }): Promise<Issue[]> {
    const where: Prisma.IssueWhereInput = {};

    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;

    if (filters?.userId) {
      const uid = String(filters.userId);
      where.OR = [{ creatorId: uid }, { ownerId: uid }];
    }
    if (filters?.userIds && !filters.userId) {
      if (filters.userIds.length === 0) return [];
      where.OR = [
        { creatorId: { in: filters.userIds } },
        { ownerId: { in: filters.userIds } },
      ];
    }

    if (filters?.portfolioId) {
      where.Project = {
        portfolioId: filters.portfolioId,
      };
    }

    return this.prisma.issue.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
            portfolioId: true,
          },
        },
        Owner: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { identifiedDate: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<Issue> {
    const issue = await this.prisma.issue.findUnique({
      where: { id },
      include: {
        Project: true,
        Owner: true,
      },
    });

    if (!issue) {
      throw new NotFoundException(`Issue with ID ${id} not found`);
    }

    return issue;
  }

  async update(id: string, data: Prisma.IssueUpdateInput): Promise<Issue> {
    try {
      return await this.prisma.issue.update({
        where: { id },
        data,
        include: {
          Project: true,
          Owner: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Issue with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Issue> {
    try {
      return await this.prisma.issue.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Issue with ID ${id} not found`);
    }
  }

  // Get issue statistics
  async getIssueStats(projectId?: string, portfolioId?: string, userIds?: string[]) {
    const where: Prisma.IssueWhereInput = {};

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
        };
      }
      where.OR = [
        { creatorId: { in: userIds } },
        { ownerId: { in: userIds } },
      ];
    }

    const [total, byStatus, byPriority] = await Promise.all([
      this.prisma.issue.count({ where }),
      this.prisma.issue.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
      this.prisma.issue.groupBy({
        by: ['priority'],
        where,
        _count: true,
      }),
    ]);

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
    };
  }

  // Get overdue issues
  async getOverdueIssues(projectId?: string, portfolioId?: string, userIds?: string[]) {
    const where: Prisma.IssueWhereInput = {
      status: { not: 'CLOSED' },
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
      where.OR = [
        { creatorId: { in: userIds } },
        { ownerId: { in: userIds } },
      ];
    }

    return this.prisma.issue.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        Owner: {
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
}
