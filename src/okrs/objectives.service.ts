import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Objective, ObjectiveStatus } from '@prisma/client';

@Injectable()
export class ObjectivesService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.ObjectiveCreateInput): Promise<Objective> {
    return this.prisma.objective.create({
      data,
      include: {
        Owner: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        KeyResults: true,
      },
    });
  }

  async findAll(filters?: {
    ownerId?: string;
    portfolioId?: string;
    projectId?: string;
    status?: ObjectiveStatus;
    userIds?: string[];
  }): Promise<Objective[]> {
    const where: Prisma.ObjectiveWhereInput = {};

    if (filters?.ownerId) where.ownerId = filters.ownerId;
    if (filters?.portfolioId) where.portfolioId = filters.portfolioId;
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.status) where.status = filters.status;
    if (filters?.userIds && !filters.ownerId) {
      if (filters.userIds.length === 0) return [];
      where.ownerId = { in: filters.userIds };
    }

    return this.prisma.objective.findMany({
      where,
      include: {
        Owner: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
        KeyResults: {
          select: {
            id: true,
            title: true,
            percentComplete: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<Objective> {
    const objective = await this.prisma.objective.findUnique({
      where: { id },
      include: {
        Owner: true,
        Project: true,
        KeyResults: {
          include: { Objective: { select: { id: true, title: true } } },
        },
      },
    });

    if (!objective) {
      throw new NotFoundException(`Objective with ID ${id} not found`);
    }

    return objective;
  }

  async update(id: string, data: Prisma.ObjectiveUpdateInput): Promise<Objective> {
    try {
      return await this.prisma.objective.update({
        where: { id },
        data,
        include: {
          Owner: true,
          Project: true,
          KeyResults: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Objective with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Objective> {
    try {
      return await this.prisma.objective.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Objective with ID ${id} not found`);
    }
  }

  // Update objective progress based on key results
  async updateProgress(id: string): Promise<Objective> {
    const objective = await this.prisma.objective.findUnique({
      where: { id },
      include: {
        KeyResults: true,
      },
    });

    if (!objective) {
      throw new NotFoundException(`Objective with ID ${id} not found`);
    }

    if (objective.KeyResults.length === 0) {
      return objective;
    }

    // Calculate average progress of all key results
    const totalProgress = objective.KeyResults.reduce(
      (sum, kr) => sum + (kr.percentComplete || 0),
      0,
    );
    const averageProgress = totalProgress / objective.KeyResults.length;

    // Determine status based on progress
    let status: ObjectiveStatus = 'ON_TRACK';
    if (averageProgress >= 100) {
      status = 'COMPLETED';
    } else if (averageProgress < 50) {
      status = 'AT_RISK';
    }

    return this.prisma.objective.update({
      where: { id },
      data: {
        percentComplete: Math.round(averageProgress),
        status,
      },
      include: {
        Owner: true,
        Project: true,
        KeyResults: true,
      },
    });
  }

  // Get OKR hierarchy for a portfolio
  async getPortfolioOKRHierarchy(portfolioId: string, userIds?: string[]) {
    const ownerFilter = userIds
      ? (userIds.length === 0 ? { in: [] as string[] } : { in: userIds })
      : undefined;
    const [portfolioObjectives, projectObjectives] = await Promise.all([
      this.prisma.objective.findMany({
        where: {
          portfolioId,
          projectId: null,
          ...(ownerFilter ? { ownerId: ownerFilter } : {}),
        },
        include: {
          Owner: {
            select: {
              id: true,
              displayName: true,
            },
          },
          KeyResults: true,
        },
      }),
      this.prisma.objective.findMany({
        where: {
          Project: {
            portfolioId,
          },
          ...(ownerFilter ? { ownerId: ownerFilter } : {}),
        },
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
          KeyResults: true,
        },
      }),
    ]);

    return {
      portfolioObjectives,
      projectObjectives,
    };
  }

  // Get OKR statistics
  async getOKRStats(portfolioId?: string, projectId?: string, userIds?: string[]) {
    const where: Prisma.ObjectiveWhereInput = {};

    if (portfolioId) where.portfolioId = portfolioId;
    if (projectId) where.projectId = projectId;
    if (userIds) {
      if (userIds.length === 0) {
        return { total: 0, byStatus: {}, averageProgress: 0 };
      }
      where.ownerId = { in: userIds };
    }

    const [total, byStatus, avgProgress] = await Promise.all([
      this.prisma.objective.count({ where }),
      this.prisma.objective.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
      this.prisma.objective.aggregate({
        where,
        _avg: {
          percentComplete: true,
        },
      }),
    ]);

    return {
      total,
      byStatus: byStatus.reduce((acc, item) => {
        acc[item.status] = item._count;
        return acc;
      }, {} as Record<string, number>),
      averageProgress: avgProgress._avg.percentComplete || 0,
    };
  }
}
