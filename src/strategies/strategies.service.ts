import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Strategy } from '@prisma/client';

@Injectable()
export class StrategiesService {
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

  async create(data: Prisma.StrategyCreateInput): Promise<Strategy> {
    return this.prisma.strategy.create({
      data,
      include: {
        Projects: { select: { id: true, name: true, status: true } },
        Objectives: { select: { id: true, title: true, status: true } },
      },
    });
  }

  async findAll(filters?: {
    q?: string;
    userIds?: string[];
  }): Promise<Strategy[]> {
    const where: Prisma.StrategyWhereInput = {};

    if (filters?.q) {
      where.OR = [
        { name: { contains: filters.q, mode: 'insensitive' } },
        { description: { contains: filters.q, mode: 'insensitive' } },
      ];
    }
    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.Projects = { some: this.projectAccessWhere(filters.userIds) };
    }

    return this.prisma.strategy.findMany({
      where,
      include: {
        Projects: { select: { id: true, name: true, status: true } },
        Objectives: { select: { id: true, title: true, status: true } },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<Strategy> {
    const strategy = await this.prisma.strategy.findUnique({
      where: { id },
      include: {
        Projects: true,
        Objectives: true,
      },
    });

    if (!strategy) {
      throw new NotFoundException(`Strategy with ID ${id} not found`);
    }

    return strategy;
  }

  async update(id: string, data: Prisma.StrategyUpdateInput): Promise<Strategy> {
    try {
      return await this.prisma.strategy.update({
        where: { id },
        data,
        include: {
          Projects: true,
          Objectives: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Strategy with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Strategy> {
    try {
      return await this.prisma.strategy.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Strategy with ID ${id} not found`);
    }
  }

  // Get strategy alignment with projects
  async getStrategyAlignment(id: string, userIds?: string[]) {
    const strategy = await this.findOne(id);

    // In the current schema, alignment is explicit via Strategy.Projects relation
    const projectWhere: Prisma.ProjectWhereInput = { strategyId: id };
    if (userIds) {
      if (userIds.length === 0) {
        return { strategy, alignedProjects: [], projectCount: 0, totalInvestment: 0, avgProgress: 0 };
      }
      Object.assign(projectWhere, this.projectAccessWhere(userIds));
    }
    const alignedProjects = await this.prisma.project.findMany({
      where: projectWhere,
      select: {
        id: true,
        name: true,
        status: true,
        percentComplete: true,
        budgetedCost: true,
        actualCost: true,
      },
    });

    return {
      strategy,
      alignedProjects,
      projectCount: alignedProjects.length,
      totalInvestment: alignedProjects.reduce((sum, p) => sum + (p.budgetedCost || 0), 0),
      avgProgress: alignedProjects.length > 0
        ? alignedProjects.reduce((sum, p) => sum + (p.percentComplete || 0), 0) / alignedProjects.length
        : 0,
    };
  }

  // Get portfolio strategy overview
  async getPortfolioStrategies(portfolioId: string, userIds?: string[]) {
    // Schema doesn't relate Strategy to Portfolio directly; approximate by projects in portfolio
    if (userIds && userIds.length === 0) return { strategies: [], totalStrategies: 0 };
    const strategies = await this.prisma.strategy.findMany({
      where: {
        Projects: {
          some: { portfolioId, ...(userIds ? this.projectAccessWhere(userIds) : {}) },
        },
      },
      include: {
        Projects: { select: { id: true, name: true, portfolioId: true } },
      },
    });

    return { strategies, totalStrategies: strategies.length };
  }

  // Get strategy statistics
  async getStrategyStats(portfolioId?: string, userIds?: string[]) {
    const where: Prisma.StrategyWhereInput = portfolioId
      ? { Projects: { some: { portfolioId } } }
      : {};
    if (userIds) {
      if (userIds.length === 0) return { total: 0 };
      where.Projects = {
        some: {
          ...(portfolioId ? { portfolioId } : {}),
          ...this.projectAccessWhere(userIds),
        },
      };
    }

    const total = await this.prisma.strategy.count({ where });
    return { total };
  }
}
