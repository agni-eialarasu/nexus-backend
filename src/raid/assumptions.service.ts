import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Assumption } from '@prisma/client';

@Injectable()
export class AssumptionsService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.AssumptionCreateInput): Promise<Assumption> {
    return this.prisma.assumption.create({
      data,
    });
  }

  async findAll(filters?: {
    projectId?: string;
    portfolioId?: string;
    validated?: boolean;
    creatorId?: string;
    userIds?: string[];
  }): Promise<Assumption[]> {
    const where: Prisma.AssumptionWhereInput = {};

    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.validated !== undefined) where.validated = filters.validated;
    if (filters?.portfolioId) where.portfolioId = filters.portfolioId;
    if (filters?.creatorId) where.creatorId = filters.creatorId;
    if (filters?.userIds && !filters.creatorId) {
      if (filters.userIds.length === 0) return [];
      where.creatorId = { in: filters.userIds };
    }

    return this.prisma.assumption.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<Assumption> {
    const assumption = await this.prisma.assumption.findUnique({
      where: { id },
    });

    if (!assumption) {
      throw new NotFoundException(`Assumption with ID ${id} not found`);
    }

    return assumption;
  }

  async update(id: string, data: Prisma.AssumptionUpdateInput): Promise<Assumption> {
    try {
      return await this.prisma.assumption.update({
        where: { id },
        data,
      });
    } catch (error) {
      throw new NotFoundException(`Assumption with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Assumption> {
    try {
      return await this.prisma.assumption.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Assumption with ID ${id} not found`);
    }
  }

  // Validate an assumption
  async validateAssumption(id: string, validated: boolean, validationNotes?: string): Promise<Assumption> {
    return this.update(id, {
      validated,
      validationNotes,
    });
  }

  // Get assumption statistics
  async getAssumptionStats(projectId?: string, portfolioId?: string, creatorId?: string, userIds?: string[]) {
    const where: Prisma.AssumptionWhereInput = {};

    if (projectId) where.projectId = projectId;
    if (portfolioId) where.portfolioId = portfolioId;
    if (creatorId) where.creatorId = creatorId;
    if (userIds && !creatorId) {
      if (userIds.length === 0) {
        return { total: 0, validated: 0, notValidated: 0, validationRate: 0 };
      }
      where.creatorId = { in: userIds };
    }

    const [total, validated, notValidated] = await Promise.all([
      this.prisma.assumption.count({ where }),
      this.prisma.assumption.count({ where: { ...where, validated: true } }),
      this.prisma.assumption.count({ where: { ...where, validated: false } }),
    ]);

    return {
      total,
      validated,
      notValidated,
      validationRate: total > 0 ? (validated / total) * 100 : 0,
    };
  }
}
