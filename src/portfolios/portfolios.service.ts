import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Portfolio } from '@prisma/client';
import { requireTenantId } from '../tenant/tenant.util';

@Injectable()
export class PortfoliosService {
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

  async create(data: Prisma.PortfolioCreateInput): Promise<Portfolio> {
    return this.prisma.portfolio.create({
      data,
      include: {
        Owner: true,
        Projects: {
          include: {
            Lead: true,
            Manager: true,
          },
        },
        StrategicCategories: { include: { StrategicCategory: true } } as any,
      },
    });
  }

  async findAll(filters?: {
    status?: string;
    ownerId?: string;
    strategicAlignment?: string;
    userIds?: string[];
  }): Promise<any[]> {
    const baseWhere: Prisma.PortfolioWhereInput = {};

    if (filters?.status) baseWhere.status = filters.status as any;
    if (filters?.ownerId) baseWhere.ownerId = filters.ownerId;
    if (filters?.strategicAlignment) baseWhere.strategicAlignment = filters.strategicAlignment;
    const where: Prisma.PortfolioWhereInput = filters?.userIds
      ? (filters.userIds.length === 0 ? { id: { in: [] } } : { AND: [baseWhere, this.portfolioAccessWhere(filters.userIds)] })
      : baseWhere;

    const rows = await this.prisma.portfolio.findMany({
      where,
      include: {
        Owner: true,
        Projects: {
          select: {
            id: true,
            name: true,
            status: true,
            budgetedCost: true,
            actualCost: true,
            percentComplete: true,
            leadUserId: true,
            managerUserId: true,
          },
        },
        StrategicCategories: { include: { StrategicCategory: true } } as any,
        _count: {
          select: {
            Projects: true,
            PortfolioMembers: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Members model:
    // - explicit members: PortfolioMember
    // - implicit members: ProjectMember (any user added to a project under this portfolio)
    // - plus the portfolio Owner
    const portfolioIds = (rows || []).map((p: any) => String(p.id)).filter(Boolean);
    const memberSetByPortfolio = new Map<string, Set<string>>();
    const addMember = (portfolioId: string | null | undefined, userId: string | null | undefined) => {
      if (!portfolioId || !userId) return;
      const pid = String(portfolioId);
      const uid = String(userId);
      if (!memberSetByPortfolio.has(pid)) memberSetByPortfolio.set(pid, new Set<string>());
      memberSetByPortfolio.get(pid)!.add(uid);
    };

    if (portfolioIds.length) {
      const [portfolioMembers, projectMembers] = await Promise.all([
        this.prisma.portfolioMember.findMany({
          where: { portfolioId: { in: portfolioIds } },
          select: { portfolioId: true, userId: true },
        }),
        this.prisma.projectMember.findMany({
          where: { Project: { portfolioId: { in: portfolioIds } } },
          select: { userId: true, Project: { select: { portfolioId: true } } },
        }),
      ]);

      (portfolioMembers || []).forEach((m: any) => addMember(m.portfolioId, m.userId));
      (projectMembers || []).forEach((m: any) => addMember(m?.Project?.portfolioId, m.userId));
    }

    // Budget model:
    // - company budget allocates to portfolio.totalBudget
    // - portfolio.totalBudget allocates to project.budgetedCost
    // - rollups use ALLOCATED budgets (not actualCost)
    return (rows || []).map((p: any) => {
      const projects = Array.isArray(p?.Projects) ? p.Projects : [];
      const portfolioBudget = Number(p?.totalBudget || 0);
      const allocated = projects.reduce((sum: number, x: any) => sum + Number(x?.budgetedCost || 0), 0);
      const categoryLinks = Array.isArray(p?.StrategicCategories) ? p.StrategicCategories : [];
      const strategicAlignments = categoryLinks
        .map((x: any) => x?.StrategicCategory?.name)
        .filter(Boolean) as string[];
      const strategicCategoryIds = categoryLinks
        .map((x: any) => x?.strategicCategoryId || x?.StrategicCategory?.id)
        .filter(Boolean) as string[];
      const members = memberSetByPortfolio.get(String(p.id)) || new Set<string>();
      if (p?.ownerId) members.add(String(p.ownerId));
      // Keep membersCount consistent with PortfolioDetail, which includes project Lead/Manager as members.
      projects.forEach((proj: any) => {
        if (proj?.leadUserId) members.add(String(proj.leadUserId));
        if (proj?.managerUserId) members.add(String(proj.managerUserId));
      });
      return {
        ...p,
        totalBudget: portfolioBudget,
        totalSpent: allocated, // legacy field used by UI; represents allocated-to-projects
        remainingBudget: portfolioBudget - allocated,
        budgetUtilization: portfolioBudget > 0 ? (allocated / portfolioBudget) * 100 : 0,
        strategicAlignments,
        strategicCategoryIds,
        membersCount: members.size || 0,
      };
    });
  }

  async findOne(id: string): Promise<Portfolio> {
    const portfolio = await this.prisma.portfolio.findUnique({
      where: { id },
      include: {
        Owner: true,
        Projects: {
          include: {
            Lead: true,
            Manager: true,
            financialEntries: true,
            risks: true,
            issues: true,
          },
        },
        StrategicCategories: { include: { StrategicCategory: true } } as any,
        PortfolioMembers: {
          include: {
            User: true,
          },
        },
        Roadmaps: true,
        Discussions: {
          include: {
            Posts: {
              take: 5,
              orderBy: {
                createdAt: 'desc',
              },
            },
          },
        },
      },
    });

    if (!portfolio) {
      throw new NotFoundException(`Portfolio with ID ${id} not found`);
    }

    return portfolio;
  }

  async canAnyUserAccessPortfolio(userIds: string[], portfolioId: string): Promise<boolean> {
    if (!userIds.length) return false;
    const pid = String(portfolioId);
    const portfolio = await this.prisma.portfolio.findFirst({
      where: {
        id: pid,
        ...this.portfolioAccessWhere(userIds),
      },
      select: { id: true },
    });
    return !!portfolio;
  }

  async setStrategicCategories(portfolioId: string, strategicCategoryIds: string[]) {
    const pid = String(portfolioId);
    const ids = Array.from(new Set((strategicCategoryIds || []).map((x) => String(x)).filter(Boolean)));
    await (this.prisma as any).portfolioStrategicCategory.deleteMany({ where: { portfolioId: pid } });
    if (!ids.length) return;
    await (this.prisma as any).portfolioStrategicCategory.createMany({
      data: ids.map((cid) => ({ portfolioId: pid, strategicCategoryId: cid })) as any,
      skipDuplicates: true,
    });
  }

  async update(id: string, data: Prisma.PortfolioUpdateInput): Promise<Portfolio> {
    try {
      return await this.prisma.portfolio.update({
        where: { id },
        data,
        include: {
          Owner: true,
          Projects: true,
        },
      });
    } catch (error) {
      throw new NotFoundException(`Portfolio with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Portfolio> {
    try {
      return await this.prisma.portfolio.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Portfolio with ID ${id} not found`);
    }
  }

  // Analytics methods
  async getPortfolioMetrics(id: string) {
    const portfolio = await this.findOne(id);

    const projects = await this.prisma.project.findMany({
      where: { portfolioId: id },
      include: {
        financialEntries: true,
        risks: true,
        issues: true,
      },
    });

    const totalBudget = Number(portfolio.totalBudget || 0);
    const totalAllocated = projects.reduce((sum, p) => sum + (p.budgetedCost || 0), 0);
    const totalSpent = totalAllocated; // for dashboard rollups, treat "spent" as allocated budget
    const avgCompletion = projects.length > 0
      ? projects.reduce((sum, p) => sum + (p.percentComplete || 0), 0) / projects.length
      : 0;

    return {
      portfolio,
      metrics: {
        totalProjects: projects.length,
        activeProjects: projects.filter(p => p.status === 'ACTIVE').length,
        completedProjects: projects.filter(p => p.status === 'COMPLETED').length,
        totalBudget,
        totalSpent,
        remainingBudget: totalBudget - totalSpent,
        budgetUtilization: totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0,
        avgCompletion,
        totalRisks: projects.reduce((sum, p) => sum + p.risks.length, 0),
        totalIssues: projects.reduce((sum, p) => sum + p.issues.length, 0),
      },
    };
  }

  async validateCompanyAllocation(portfolioIdToExclude: string | null, desiredPortfolioBudget: number) {
    const company = await (this.prisma as any).companyBudget.findUnique({ where: { id: 'company' } });
    const companyTotal = company?.totalBudget != null ? Number(company.totalBudget) : null;
    if (companyTotal == null) return; // no company budget configured; allow

    const portfolios = await this.prisma.portfolio.findMany({
      where: portfolioIdToExclude ? { id: { not: portfolioIdToExclude } } : undefined,
      select: { totalBudget: true },
    });
    const used = (portfolios || []).reduce((s, p) => s + Number(p.totalBudget || 0), 0);
    const remaining = companyTotal - used;
    if (desiredPortfolioBudget > remaining + 1e-9) {
      throw new BadRequestException(`Company budget exceeded. Remaining ${remaining}, requested ${desiredPortfolioBudget}.`);
    }
  }

  async getStrategicAlignment(userIds?: string[]) {
    const where: Prisma.PortfolioWhereInput = {};
    if (userIds) {
      if (userIds.length === 0) return [];
      Object.assign(where, this.portfolioAccessWhere(userIds));
    }
    const portfolios = await this.prisma.portfolio.findMany({
      where,
      include: {
        Projects: {
          select: {
            budgetedCost: true,
            actualCost: true,
          },
        },
      },
    });

    const alignmentData = portfolios.reduce((acc, portfolio) => {
      const alignment = portfolio.strategicAlignment || 'Undefined';
      const budget = portfolio.Projects.reduce((sum, p) => sum + (p.budgetedCost || 0), 0);

      if (!acc[alignment]) {
        acc[alignment] = 0;
      }
      acc[alignment] += budget;

      return acc;
    }, {} as Record<string, number>);

    return Object.entries(alignmentData).map(([name, value]) => ({
      name,
      value,
    }));
  }

  async listMembers(portfolioId: string) {
    // ensure portfolio exists
    await this.findOne(portfolioId);
    return this.prisma.portfolioMember.findMany({
      where: { portfolioId },
      include: { User: true },
      orderBy: { addedAt: 'desc' },
    });
  }

  async addMember(portfolioId: string, data: { userId: string; role?: string | null }) {
    const tenantId = requireTenantId();
    // ensure portfolio exists
    await this.findOne(portfolioId);
    // ensure user exists
    const user = await this.prisma.user.findUnique({ where: { id: data.userId } });
    if (!user) throw new NotFoundException(`User with ID ${data.userId} not found`);

    await this.prisma.portfolioMember.upsert({
      where: { portfolioId_userId: { portfolioId, userId: data.userId } },
      update: { role: data.role || 'member' },
      create: { tenantId, portfolioId, userId: data.userId, role: data.role || 'member' },
    });

    return this.listMembers(portfolioId);
  }

  async removeMember(portfolioId: string, userId: string) {
    // ensure portfolio exists
    await this.findOne(portfolioId);
    await this.prisma.portfolioMember.delete({
      where: { portfolioId_userId: { portfolioId, userId } },
    });
    return this.listMembers(portfolioId);
  }
}
