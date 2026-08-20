import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Dashboard } from '@prisma/client';

@Injectable()
export class DashboardsService {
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

  private portfolioAccessWhere(userIds: string[]): Prisma.PortfolioWhereInput {
    return {
      OR: [
        { ownerId: { in: userIds } },
        { PortfolioMembers: { some: { userId: { in: userIds } } } },
        { Projects: { some: this.projectAccessWhere(userIds) } },
      ],
    };
  }

  async create(data: Prisma.DashboardCreateInput): Promise<Dashboard> {
    return this.prisma.dashboard.create({
      data,
      include: {
        Widgets: true,
      },
    });
  }

  async findAll(filters?: {
    type?: string;
    ownerId?: string;
    isPublic?: boolean;
  }): Promise<Dashboard[]> {
    const where: Prisma.DashboardWhereInput = {};

    if (filters?.type) where.type = filters.type as any;
    if (filters?.ownerId) where.ownerId = filters.ownerId;
    if (filters?.isPublic !== undefined) where.isPublic = filters.isPublic;

    return this.prisma.dashboard.findMany({
      where,
      include: {
        Widgets: true,
      },
      orderBy: [
        { isDefault: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async findOne(id: string): Promise<Dashboard> {
    const dashboard = await this.prisma.dashboard.findUnique({
      where: { id },
      include: {
        Widgets: {
          orderBy: {
            createdAt: 'asc',
          },
        },
      },
    });

    if (!dashboard) {
      throw new NotFoundException(`Dashboard with ID ${id} not found`);
    }

    return dashboard;
  }

  async update(id: string, data: Prisma.DashboardUpdateInput): Promise<Dashboard> {
    try {
      return await this.prisma.dashboard.update({
        where: { id },
        data,
        include: {
          Widgets: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Dashboard with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Dashboard> {
    try {
      return await this.prisma.dashboard.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Dashboard with ID ${id} not found`);
    }
  }

  // Get executive dashboard data
  async getExecutiveDashboard(userIds?: string[]) {
    if (userIds && userIds.length === 0) {
      return {
        portfolios: { total: 0, active: 0 },
        projects: { total: 0, onTrack: 0, atRisk: 0, offTrack: 0 },
        financial: {
          totalBudget: 0,
          totalSpent: 0,
          totalPlanned: 0,
          companyBudget: null,
          companyRemainingBudget: null,
          companyUnallocatedBudget: null,
          portfolioBreakdown: [],
          fiscalSeries: [],
        },
        raid: { activeRisks: 0, activeIssues: 0 },
        requests: { pending: 0 },
      };
    }
    const portfolioWhere = userIds ? this.portfolioAccessWhere(userIds) : undefined;
    const projectWhere = userIds ? this.projectAccessWhere(userIds) : undefined;
    const riskIssueWhere = userIds
      ? { OR: [{ creatorId: { in: userIds } }, { ownerId: { in: userIds } }] }
      : undefined;
    const requestWhere = userIds
      ? { OR: [{ creatorId: { in: userIds } }, { ownerId: { in: userIds } }] }
      : undefined;
    const [
      portfolios,
      projects,
      risks,
      issues,
      requests,
      companyBudget,
      fiscalSummary,
    ] = await Promise.all([
      this.prisma.portfolio.findMany({
        where: portfolioWhere,
        include: {
          Projects: true,
        },
      }),
      this.prisma.project.findMany({
        where: projectWhere,
        include: {
          financialEntries: true,
          risks: true,
          issues: true,
        },
      }),
      this.prisma.risk.findMany({
        where: {
          status: {
            in: ['NEW', 'IN_WORK'],
          },
          ...(riskIssueWhere ? riskIssueWhere : {}),
        },
      }),
      this.prisma.issue.findMany({
        where: {
          status: {
            in: ['NEW', 'IN_WORK'],
          },
          ...(riskIssueWhere ? riskIssueWhere : {}),
        },
      }),
      this.prisma.request.findMany({
        where: {
          status: {
            in: ['SUBMITTED', 'IN_EVALUATION'],
          },
          ...(requestWhere ? requestWhere : {}),
        },
      }),
      (this.prisma as any).companyBudget.findUnique({ where: { id: 'company' } }),
      this.prisma.projectFinancial.findMany({
        where: projectWhere ? { Project: projectWhere } : undefined,
        select: {
          fiscalYear: true,
          fiscalQuarter: true,
          type: true,
          amount: true,
          transactionDate: true,
        },
      }),
    ]);

    // Project status summary
    const projectsSummary = {
      total: projects.length,
      onTrack: projects.filter(p => p.status === 'ON_TRACK').length,
      atRisk: projects.filter(p => p.status === 'AT_RISK').length,
      offTrack: projects.filter(p => p.status === 'OFF_TRACK').length,
    };

    // Financial summary
    const financialSummary = {
      totalBudget: projects.reduce((sum, p) => sum + (p.budgetedCost || 0), 0),
      // Treat "spent" as allocated budget (project budgetedCost). Actuals are tracked, but not used for rollups.
      totalSpent: projects.reduce((sum, p) => sum + (p.budgetedCost || 0), 0),
      totalPlanned: projects.reduce((sum, p) => sum + (p.totalFunding || 0), 0),
    };

    const companyTotalBudget = companyBudget?.totalBudget ?? null;
    const companyRemainingBudget =
      companyTotalBudget != null ? companyTotalBudget - financialSummary.totalSpent : null;

    const portfolioBreakdown = (portfolios || []).map((p: any) => {
      const budget = Number(p?.totalBudget || 0);
      const allocated = (p.Projects || []).reduce((s: number, x: any) => s + Number(x?.budgetedCost || 0), 0);
      const remaining = budget - allocated;
      const utilization = budget > 0 ? (allocated / budget) * 100 : 0;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        projects: Array.isArray(p.Projects) ? p.Projects.length : 0,
        budget,
        spent: allocated,
        remaining,
        utilization,
      };
    });

    const totalPortfolioBudget = portfolioBreakdown.reduce((s: number, x: any) => s + (x.budget || 0), 0);
    const companyUnallocatedBudget =
      companyTotalBudget != null ? companyTotalBudget - totalPortfolioBudget : null;

    // Fiscal burn series:
    // - allocation: project budgetedCost is the budget of record (no project-level FUNDING entries)
    // - spend: COST + EXPENSE financial entries
    // The UI compares this to "project spend" (which is cumulative), so we expose cumulative spend over time.
    const quarterOf = (d: Date) => Math.floor(d.getUTCMonth() / 3) + 1;
    const lastNQuarters = (n: number) => {
      const out: Array<{ y: number; q: number }> = [];
      const now = new Date();
      let y = now.getUTCFullYear();
      let q = quarterOf(now);
      for (let i = 0; i < n; i++) {
        out.unshift({ y, q });
        q -= 1;
        if (q <= 0) {
          q = 4;
          y -= 1;
        }
      }
      return out;
    };

    const allocatedTotal = Number(financialSummary.totalSpent || 0); // allocated budget rollup
    const fiscalMap = new Map<string, any>();
    const periods = lastNQuarters(8);
    periods.forEach(({ y, q }) => {
      const key = `${y}-Q${q}`;
      fiscalMap.set(key, {
        fiscalYear: y,
        fiscalQuarter: q,
        period: key,
        // Keep property name "funding" for backward compatibility with the frontend chart,
        // but it represents allocated budget.
        funding: allocatedTotal,
        costs: 0,
        expenses: 0,
        revenue: 0,
      });
    });

    (fiscalSummary || []).forEach((f) => {
      const type = String(f?.type || '').toUpperCase();
      const amt = Number(f?.amount || 0);
      if (!amt || !Number.isFinite(amt)) return;
      // Some rows may not have fiscalYear/Quarter populated (real data). Derive from transactionDate in that case.
      const fy = f?.fiscalYear != null ? Number(f.fiscalYear) : null;
      const fq = f?.fiscalQuarter != null ? Number(f.fiscalQuarter) : null;
      const d = f?.transactionDate ? new Date(f.transactionDate as any) : null;
      const y = fy != null && Number.isFinite(fy) ? fy : d ? d.getUTCFullYear() : null;
      const q = fq != null && Number.isFinite(fq) ? fq : d ? quarterOf(d) : null;
      if (y == null || q == null) return;
      const key = `${y}-Q${q}`;
      if (!fiscalMap.has(key)) return; // keep last 8 quarters only
      const row = fiscalMap.get(key);
      if (type === 'COST') row.costs += amt;
      else if (type === 'EXPENSE') row.expenses += amt;
      else if (type === 'REVENUE') row.revenue += amt;
    });

    const sortedPeriods = Array.from(fiscalMap.values()).sort((a, b) => (a.fiscalYear - b.fiscalYear) || (a.fiscalQuarter - b.fiscalQuarter));
    let runningSpend = 0;
    const fiscalSeries = sortedPeriods.map((r) => {
      const periodSpend = (r.costs || 0) + (r.expenses || 0);
      runningSpend += periodSpend;
      return {
        ...r,
        // The UI expects totalCost; we use it as cumulative spend so it aligns with "project spend" intuition.
        totalCost: runningSpend,
        net: (r.revenue || 0) - periodSpend,
      };
    });

    return {
      portfolios: {
        total: portfolios.length,
        active: portfolios.filter(p => p.status === 'ACTIVE').length,
      },
      projects: projectsSummary,
      financial: {
        ...financialSummary,
        companyBudget: companyBudget
          ? {
              totalBudget: companyBudget.totalBudget,
              fiscalYear: companyBudget.fiscalYear,
              currency: companyBudget.currency,
              updatedAt: companyBudget.updatedAt,
            }
          : null,
        companyRemainingBudget,
        companyUnallocatedBudget,
        portfolioBreakdown,
        fiscalSeries,
      },
      raid: {
        activeRisks: risks.length,
        activeIssues: issues.length,
      },
      requests: {
        pending: requests.length,
      },
    };
  }
}
