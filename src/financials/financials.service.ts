import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, ProjectFinancial, FinancialEntryType } from '@prisma/client';

@Injectable()
export class FinancialsService {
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

  async getCompanyBudget() {
    return (this.prisma as any).companyBudget.findUnique({ where: { id: 'company' } });
  }

  async upsertCompanyBudget(payload: { totalBudget: number; fiscalYear?: number | null; currency?: string | null }) {
    const totalBudget = Number(payload.totalBudget);
    if (!Number.isFinite(totalBudget) || totalBudget <= 0) {
      throw new BadRequestException('totalBudget must be a positive number');
    }
    const fiscalYear = payload.fiscalYear != null ? Number(payload.fiscalYear) : null;
    if (fiscalYear != null && (!Number.isFinite(fiscalYear) || fiscalYear < 2000 || fiscalYear > 3000)) {
      throw new BadRequestException('fiscalYear must be a valid year');
    }
    const currency = (payload.currency || 'USD').toUpperCase();

    // Guardrail: company budget must not be set below already-allocated portfolio budgets.
    const portfolios = await this.prisma.portfolio.findMany({ select: { totalBudget: true } });
    const allocatedToPortfolios = (portfolios || []).reduce((s, p) => s + Number(p.totalBudget || 0), 0);
    if (totalBudget + 1e-9 < allocatedToPortfolios) {
      throw new BadRequestException(
        `Company budget cannot be less than total portfolio budgets. Portfolios currently total ${allocatedToPortfolios}, requested company budget ${totalBudget}.`,
      );
    }

    return (this.prisma as any).companyBudget.upsert({
      where: { id: 'company' },
      create: {
        id: 'company',
        totalBudget,
        fiscalYear,
        currency,
      },
      update: {
        totalBudget,
        fiscalYear,
        currency,
      },
    });
  }

  async create(data: Prisma.ProjectFinancialCreateInput): Promise<ProjectFinancial> {
    const t = String((data as any)?.type || '').toUpperCase();
    if (t === 'FUNDING' || t === 'ALLOCATION') {
      throw new BadRequestException('Project financial entries do not support FUNDING/ALLOCATION. Use company/portfolio/project budgets instead.');
    }
    const financial = await this.prisma.projectFinancial.create({
      data,
      include: {
        Project: true,
      },
    });

    // Update project totals
    await this.updateProjectFinancials(data.Project.connect.id);

    return financial;
  }

  async findAll(filters?: {
    projectId?: string;
    type?: FinancialEntryType;
    fiscalYear?: number;
    fiscalQuarter?: number;
    userIds?: string[];
  }): Promise<ProjectFinancial[]> {
    const where: Prisma.ProjectFinancialWhereInput = {};

    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.type) where.type = filters.type;
    if (filters?.fiscalYear) where.fiscalYear = filters.fiscalYear;
    if (filters?.fiscalQuarter) where.fiscalQuarter = filters.fiscalQuarter;
    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.Project = this.projectAccessWhere(filters.userIds);
    }

    return this.prisma.projectFinancial.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        transactionDate: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<ProjectFinancial> {
    const financial = await this.prisma.projectFinancial.findUnique({
      where: { id },
      include: {
        Project: true,
      },
    });

    if (!financial) {
      throw new NotFoundException(`Financial entry with ID ${id} not found`);
    }

    return financial;
  }

  async update(id: string, data: Prisma.ProjectFinancialUpdateInput): Promise<ProjectFinancial> {
    try {
      const t = (data as any)?.type != null ? String((data as any).type || '').toUpperCase() : null;
      if (t === 'FUNDING' || t === 'ALLOCATION') {
        throw new BadRequestException('Project financial entries do not support FUNDING/ALLOCATION. Use company/portfolio/project budgets instead.');
      }
      const financial = await this.prisma.projectFinancial.update({
        where: { id },
        data,
        include: {
          Project: true,
        },
      });

      // Update project totals
      await this.updateProjectFinancials(financial.projectId);

      return financial;
    } catch (error) {
      throw new NotFoundException(`Financial entry with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<ProjectFinancial> {
    try {
      const financial = await this.prisma.projectFinancial.delete({
        where: { id },
      });

      // Update project totals
      await this.updateProjectFinancials(financial.projectId);

      return financial;
    } catch (error) {
      throw new NotFoundException(`Financial entry with ID ${id} not found`);
    }
  }

  // Get project budget health
  async getProjectBudgetHealth(projectId: string) {
    const [project, financials] = await Promise.all([
      this.prisma.project.findUnique({
        where: { id: projectId },
      }),
      this.prisma.projectFinancial.findMany({
        where: { projectId },
      }),
    ]);

    if (!project) {
      throw new NotFoundException(`Project with ID ${projectId} not found`);
    }

    const totalFunding = Number(project.budgetedCost || 0); // allocation is the budget of record for a project

    const totalCosts = financials
      .filter(f => f.type === 'EXPENSE' || f.type === 'COST')
      .reduce((sum, f) => sum + f.amount, 0);

    const budgetUtilization = totalFunding > 0 ? (totalCosts / totalFunding) * 100 : 0;

    let budgetHealth = 'Healthy';
    if (budgetUtilization > 100) {
      budgetHealth = 'Over Budget';
    } else if (budgetUtilization > 90) {
      budgetHealth = 'Warning';
    }

    return {
      projectId,
      projectName: project.name,
      totalFunding,
      totalCosts,
      costBalance: totalFunding - totalCosts,
      budgetUtilization,
      budgetHealth,
      budgetedCost: project.budgetedCost || 0,
      actualCost: project.actualCost || 0,
      variance: (project.budgetedCost || 0) - (project.actualCost || 0),
    };
  }

  // Get financial summary by fiscal period
  async getFiscalSummary(fiscalYear?: number, fiscalQuarter?: number, userIds?: string[]) {
    const where: Prisma.ProjectFinancialWhereInput = {};
    if (fiscalYear) where.fiscalYear = fiscalYear;
    if (fiscalQuarter) where.fiscalQuarter = fiscalQuarter;
    if (userIds) {
      if (userIds.length === 0) return [];
      where.Project = this.projectAccessWhere(userIds);
    }

    const financials = await this.prisma.projectFinancial.findMany({
      where,
      include: {
        Project: {
          select: {
            id: true,
            name: true,
            portfolioId: true,
          },
        },
      },
    });

    const summary = financials.reduce((acc, f) => {
      const key = `${f.fiscalYear}-Q${f.fiscalQuarter}`;

      if (!acc[key]) {
        acc[key] = {
          fiscalYear: f.fiscalYear,
          fiscalQuarter: f.fiscalQuarter,
          funding: 0,
          costs: 0,
          expenses: 0,
          revenue: 0,
        };
      }

      switch (f.type) {
        case 'FUNDING':
        case 'ALLOCATION':
          acc[key].funding += f.amount;
          break;
        case 'COST':
          acc[key].costs += f.amount;
          break;
        case 'EXPENSE':
          acc[key].expenses += f.amount;
          break;
        case 'REVENUE':
          acc[key].revenue += f.amount;
          break;
      }

      return acc;
    }, {} as Record<string, any>);

    return Object.values(summary);
  }

  // Private helper to update project financial totals
  private async updateProjectFinancials(projectId: string) {
    const [project, financials] = await Promise.all([
      this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true, budgetedCost: true } }),
      this.prisma.projectFinancial.findMany({ where: { projectId } }),
    ]);
    const totalFunding = Number(project?.budgetedCost || 0); // allocation is the budget of record for a project

    const actualCost = financials
      .filter(f => f.type === 'EXPENSE' || f.type === 'COST')
      .reduce((sum, f) => sum + f.amount, 0);

    const costBalance = totalFunding - actualCost;

    let budgetHealth = 'Healthy';
    if (totalFunding > 0) {
      const utilization = (actualCost / totalFunding) * 100;
      if (utilization > 100) {
        budgetHealth = 'Over Budget';
      } else if (utilization > 90) {
        budgetHealth = 'Warning';
      }
    }

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        totalFunding,
        actualCost,
        costBalance,
        budgetHealth,
      },
    });
  }
}
