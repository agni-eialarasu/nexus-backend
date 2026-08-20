import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Risk, RiskStatus, RiskProbability, RiskImpact } from '@prisma/client';

@Injectable()
export class RisksService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.RiskCreateInput): Promise<Risk> {
    return this.prisma.risk.create({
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
    status?: RiskStatus;
    probability?: RiskProbability;
    impact?: RiskImpact;
    userId?: string; // if set, only return risks owned/created by this user
    userIds?: string[];
  }): Promise<Risk[]> {
    const where: Prisma.RiskWhereInput = {};

    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.status) where.status = filters.status;
    if (filters?.probability) where.probability = filters.probability;
    if (filters?.impact) where.impact = filters.impact;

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

    // Filter by portfolio through project relation
    if (filters?.portfolioId) {
      where.Project = {
        portfolioId: filters.portfolioId,
      };
    }

    return this.prisma.risk.findMany({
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
        { riskScore: 'desc' },
        { identifiedDate: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<Risk> {
    const risk = await this.prisma.risk.findUnique({
      where: { id },
      include: {
        Project: true,
        Owner: true,
      },
    });

    if (!risk) {
      throw new NotFoundException(`Risk with ID ${id} not found`);
    }

    return risk;
  }

  async update(id: string, data: Prisma.RiskUpdateInput): Promise<Risk> {
    try {
      return await this.prisma.risk.update({
        where: { id },
        data,
        include: {
          Project: true,
          Owner: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Risk with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Risk> {
    try {
      return await this.prisma.risk.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Risk with ID ${id} not found`);
    }
  }

  // Get risk matrix data for visualization
  async getRiskMatrix(projectId?: string, portfolioId?: string, userIds?: string[]) {
    const where: Prisma.RiskWhereInput = { status: { not: 'CLOSED' } };

    if (projectId) where.projectId = projectId;
    if (portfolioId) {
      where.Project = {
        portfolioId,
      };
    }
    if (userIds) {
      if (userIds.length === 0) {
        return {
          matrix: {},
          totalRisks: 0,
          highRisks: 0,
          mediumRisks: 0,
          lowRisks: 0,
        };
      }
      where.OR = [
        { creatorId: { in: userIds } },
        { ownerId: { in: userIds } },
      ];
    }

    const risks = await this.prisma.risk.findMany({
      where,
      select: {
        id: true,
        title: true,
        probability: true,
        impact: true,
        riskScore: true,
        status: true,
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Group risks by probability and impact for matrix visualization
    const matrix = risks.reduce((acc, risk) => {
      const key = `${risk.probability}-${risk.impact}`;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(risk);
      return acc;
    }, {} as Record<string, any[]>);

    return {
      matrix,
      totalRisks: risks.length,
      highRisks: risks.filter(r => r.riskScore >= 15).length,
      mediumRisks: risks.filter(r => r.riskScore >= 8 && r.riskScore < 15).length,
      lowRisks: risks.filter(r => r.riskScore < 8).length,
    };
  }

  // Get top risks by score
  async getTopRisks(limit: number = 10, projectId?: string, portfolioId?: string, userIds?: string[]) {
    const where: Prisma.RiskWhereInput = { status: { not: 'CLOSED' } };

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

    return this.prisma.risk.findMany({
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
        riskScore: 'desc',
      },
      take: limit,
    });
  }
}
