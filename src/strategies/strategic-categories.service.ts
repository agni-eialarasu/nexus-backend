import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, StrategicCategory } from '@prisma/client';

@Injectable()
export class StrategicCategoriesService {
  constructor(private prisma: PrismaService) {}

  private portfolioAccessWhere(userIds: string[]): Prisma.PortfolioWhereInput {
    return {
      OR: [
        { ownerId: { in: userIds } },
        { PortfolioMembers: { some: { userId: { in: userIds } } } },
        {
          Projects: {
            some: {
              OR: [
                { leadUserId: { in: userIds } },
                { managerUserId: { in: userIds } },
                { members: { some: { userId: { in: userIds } } } },
                { resourceAssignments: { some: { userId: { in: userIds } } } },
              ],
            },
          },
        },
      ],
    };
  }

  async create(data: Prisma.StrategicCategoryCreateInput): Promise<StrategicCategory> {
    return this.prisma.strategicCategory.create({
      data,
      include: {
        Projects: { select: { id: true, name: true, status: true } },
      },
    });
  }

  async findAll(portfolioId?: string, userIds?: string[]): Promise<StrategicCategory[]> {
    const where: Prisma.StrategicCategoryWhereInput = {};
    if (userIds) {
      if (userIds.length === 0) return [];
      where.Portfolios = {
        some: {
          Portfolio: this.portfolioAccessWhere(userIds),
        },
      };
    }

    return this.prisma.strategicCategory.findMany({
      where,
      include: {
        Projects: { select: { id: true, name: true, status: true } },
        Portfolios: {
          select: {
            portfolioId: true,
            Portfolio: { select: { id: true, name: true, totalBudget: true } },
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async getPortfolioSummary(userIds?: string[]) {
    const where: Prisma.StrategicCategoryWhereInput = {};
    if (userIds) {
      if (userIds.length === 0) {
        return {
          totalCategories: 0,
          totalPortfoliosMapped: 0,
          totalProjectsMapped: 0,
          totalDistinctPortfolios: 0,
          totalDistinctProjects: 0,
          totalDistinctPortfolioBudget: 0,
          totalDistinctAllocatedBudget: 0,
          rows: [],
        };
      }
      where.Portfolios = {
        some: {
          Portfolio: this.portfolioAccessWhere(userIds),
        },
      };
    }
    const categories = await this.prisma.strategicCategory.findMany({
      where,
      include: {
        Portfolios: {
          include: {
            Portfolio: {
              include: {
                Projects: { select: { id: true, name: true, status: true, budgetedCost: true } },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const rows = (categories || []).map((c: any) => {
      const portfolios = (c.Portfolios || []).map((x: any) => x.Portfolio).filter(Boolean);
      const portfolioBudget = portfolios.reduce((s: number, p: any) => s + Number(p?.totalBudget || 0), 0);
      const projects = portfolios.flatMap((p: any) => (Array.isArray(p?.Projects) ? p.Projects : []));
      const projectCount = projects.length;
      const allocated = projects.reduce((s: number, pr: any) => s + Number(pr?.budgetedCost || 0), 0);
      return {
        id: c.id,
        name: c.name,
        description: c.description,
        color: c.color,
        startDate: c.startDate,
        endDate: c.endDate,
        portfoliosCount: portfolios.length,
        projectsCount: projectCount,
        portfolioBudget,
        allocatedBudget: allocated,
        portfolios: portfolios.map((p: any) => ({ id: p.id, name: p.name, totalBudget: p.totalBudget })),
        // Projects under this alignment (duplicates across alignments are expected/allowed if portfolios map to multiple themes).
        projects: projects.map((pr: any) => ({
          id: pr.id,
          name: pr.name,
          status: pr.status,
          budgetedCost: pr.budgetedCost,
        })),
      };
    });

    // Distinct rollups (avoid double counting when a portfolio maps to multiple categories)
    const portfolioById = new Map<string, any>();
    const projectIds = new Set<string>();
    for (const c of categories || []) {
      for (const link of c?.Portfolios || []) {
        const p = link?.Portfolio;
        if (!p?.id) continue;
        portfolioById.set(String(p.id), p);
        (p.Projects || []).forEach((pr: any) => {
          if (pr?.id) projectIds.add(String(pr.id));
        });
      }
    }
    const distinctPortfolios = Array.from(portfolioById.values());
    const totalDistinctPortfolioBudget = distinctPortfolios.reduce((s: number, p: any) => s + Number(p?.totalBudget || 0), 0);
    const totalDistinctAllocatedBudget = distinctPortfolios
      .flatMap((p: any) => (Array.isArray(p?.Projects) ? p.Projects : []))
      .reduce((s: number, pr: any) => s + Number(pr?.budgetedCost || 0), 0);

    return {
      totalCategories: rows.length,
      totalPortfoliosMapped: rows.reduce((s: number, r: any) => s + Number(r.portfoliosCount || 0), 0),
      totalProjectsMapped: rows.reduce((s: number, r: any) => s + Number(r.projectsCount || 0), 0),
      totalDistinctPortfolios: distinctPortfolios.length,
      totalDistinctProjects: projectIds.size,
      totalDistinctPortfolioBudget,
      totalDistinctAllocatedBudget,
      rows,
    };
  }

  async findOne(id: string): Promise<StrategicCategory> {
    const category = await this.prisma.strategicCategory.findUnique({
      where: { id },
      include: {
        Projects: true,
      },
    });

    if (!category) {
      throw new NotFoundException(`Strategic category with ID ${id} not found`);
    }

    return category;
  }

  async update(id: string, data: Prisma.StrategicCategoryUpdateInput): Promise<StrategicCategory> {
    try {
      return await this.prisma.strategicCategory.update({
        where: { id },
        data,
        include: {
          Projects: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Strategic category with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<StrategicCategory> {
    try {
      return await this.prisma.strategicCategory.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Strategic category with ID ${id} not found`);
    }
  }
}
