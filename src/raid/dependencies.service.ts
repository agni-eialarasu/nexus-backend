import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Dependency, DependencyStatus, DependencyType } from '@prisma/client';

@Injectable()
export class DependenciesService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.DependencyCreateInput): Promise<Dependency> {
    return this.prisma.dependency.create({
      data,
      include: {
        DependentProject: { select: { id: true, name: true, status: true } },
        DependencyProject: { select: { id: true, name: true, status: true } },
      },
    });
  }

  async findAll(filters?: {
    projectId?: string;
    portfolioId?: string;
    dependentOnProjectId?: string;
    status?: DependencyStatus;
    type?: DependencyType;
    creatorId?: string;
    userIds?: string[];
  }): Promise<Dependency[]> {
    const where: Prisma.DependencyWhereInput = {};

    // Back-compat: projectId => dependentProjectId, dependentOnProjectId => dependencyProjectId
    if (filters?.projectId) where.dependentProjectId = filters.projectId;
    if (filters?.dependentOnProjectId) where.dependencyProjectId = filters.dependentOnProjectId;
    if (filters?.status) where.status = filters.status;
    if (filters?.type) where.type = filters.type;
    if (filters?.creatorId) where.creatorId = filters.creatorId;
    if (filters?.userIds && !filters.creatorId) {
      if (filters.userIds.length === 0) return [];
      where.creatorId = { in: filters.userIds };
    }

    if (filters?.portfolioId) {
      where.DependentProject = { portfolioId: filters.portfolioId };
    }

    return this.prisma.dependency.findMany({
      where,
      include: {
        DependentProject: { select: { id: true, name: true, portfolioId: true, status: true } },
        DependencyProject: { select: { id: true, name: true, status: true } },
      },
      orderBy: [
        { status: 'asc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<Dependency> {
    const dependency = await this.prisma.dependency.findUnique({
      where: { id },
      include: {
        DependentProject: true,
        DependencyProject: true,
      },
    });

    if (!dependency) {
      throw new NotFoundException(`Dependency with ID ${id} not found`);
    }

    return dependency;
  }

  async update(id: string, data: Prisma.DependencyUpdateInput): Promise<Dependency> {
    try {
      return await this.prisma.dependency.update({
        where: { id },
        data,
        include: {
          DependentProject: true,
          DependencyProject: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Dependency with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Dependency> {
    try {
      return await this.prisma.dependency.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Dependency with ID ${id} not found`);
    }
  }

  // Get dependency chain for a project (what it depends on and what depends on it)
  async getDependencyChain(projectId: string) {
    const [dependencies, dependents] = await Promise.all([
      this.prisma.dependency.findMany({
        where: { dependentProjectId: projectId },
        include: {
          DependencyProject: {
            select: {
              id: true,
              name: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.dependency.findMany({
        where: { dependencyProjectId: projectId },
        include: {
          DependentProject: {
            select: {
              id: true,
              name: true,
              status: true,
            },
          },
        },
      }),
    ]);

    return {
      dependencies: dependencies.map(d => ({
        id: d.id,
        type: d.type,
        status: d.status,
        description: d.description,
        project: (d as any).DependencyProject,
      })),
      dependents: dependents.map(d => ({
        id: d.id,
        type: d.type,
        status: d.status,
        description: d.description,
        project: (d as any).DependentProject,
      })),
    };
  }

  // Get blocked dependencies (at risk or blocked status)
  async getBlockedDependencies(projectId?: string, portfolioId?: string) {
    const where: Prisma.DependencyWhereInput = {
      status: 'ACTIVE',
    };

    if (projectId) where.dependentProjectId = projectId;
    if (portfolioId) {
      where.DependentProject = { portfolioId };
    }

    return this.prisma.dependency.findMany({
      where,
      include: {
        DependentProject: { select: { id: true, name: true, status: true } },
        DependencyProject: { select: { id: true, name: true, status: true } },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  // Get dependency statistics
  async getDependencyStats(projectId?: string, portfolioId?: string, creatorId?: string, userIds?: string[]) {
    const where: Prisma.DependencyWhereInput = {};

    if (projectId) where.dependentProjectId = projectId;
    if (portfolioId) {
      where.DependentProject = { portfolioId };
    }
    if (creatorId) where.creatorId = creatorId;
    if (userIds && !creatorId) {
      if (userIds.length === 0) return { total: 0, byStatus: {}, byType: {} };
      where.creatorId = { in: userIds };
    }

    const [total, byStatus, byType] = await Promise.all([
      this.prisma.dependency.count({ where }),
      this.prisma.dependency.groupBy({
        by: ['status'],
        where,
        _count: true,
      }),
      this.prisma.dependency.groupBy({
        by: ['type'],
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
      byType: byType.reduce((acc, item) => {
        acc[item.type] = item._count;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}
