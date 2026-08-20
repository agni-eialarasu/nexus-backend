import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Project, ProjectPriority, ProjectStatus, MilestoneStatus } from '@prisma/client';
import { requireTenantId } from '../tenant/tenant.util';

@Injectable()
export class PpmProjectsService {
  constructor(private prisma: PrismaService) {}

  private async validatePortfolioAllocation(portfolioId: string, projectIdToExclude: string | null, desiredProjectBudget: number) {
    const portfolio = await this.prisma.portfolio.findUnique({ where: { id: portfolioId }, select: { id: true, totalBudget: true } });
    if (!portfolio) throw new BadRequestException(`Invalid portfolioId "${portfolioId}"`);
    const portfolioBudget = Number(portfolio.totalBudget || 0);
    if (portfolioBudget <= 0) throw new BadRequestException('Portfolio budget must be set before allocating project budgets.');

    const projects = await this.prisma.project.findMany({
      where: {
        portfolioId,
        ...(projectIdToExclude ? { id: { not: projectIdToExclude } } : {}),
      },
      select: { budgetedCost: true },
    });
    const allocated = (projects || []).reduce((s, p) => s + Number(p.budgetedCost || 0), 0);
    const remaining = portfolioBudget - allocated;
    if (desiredProjectBudget > remaining + 1e-9) {
      throw new BadRequestException(`Portfolio budget exceeded. Remaining ${remaining}, requested ${desiredProjectBudget}.`);
    }
  }

  async findAll(filters?: {
    portfolioId?: string;
    status?: ProjectStatus;
    priority?: ProjectPriority;
    source?: 'jira' | 'internal';
    userId?: string; // if provided, only return projects assigned to this user
    userIds?: string[];
  }): Promise<Project[]> {
    const where: Prisma.ProjectWhereInput = {};

    if (filters?.portfolioId) where.portfolioId = filters.portfolioId;
    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;
    if (filters?.source === 'jira') where.jiraKey = { not: null };
    if (filters?.source === 'internal') where.jiraKey = null;

    if (filters?.userId) {
      const uid = String(filters.userId);
      where.OR = [
        { leadUserId: uid },
        { managerUserId: uid },
        { members: { some: { userId: uid } } },
        { resourceAssignments: { some: { userId: uid } } },
      ];
    } else if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.OR = [
        { leadUserId: { in: filters.userIds } },
        { managerUserId: { in: filters.userIds } },
        { members: { some: { userId: { in: filters.userIds } } } },
        { resourceAssignments: { some: { userId: { in: filters.userIds } } } },
      ];
    }

    return this.prisma.project.findMany({
      where,
      include: {
        Portfolio: { select: { id: true, name: true } },
      },
      orderBy: [{ updatedAt: 'desc' }],
    });
  }

  async findAllForUser(userId: string, filters?: Omit<Parameters<PpmProjectsService['findAll']>[0], 'userId'>) {
    return this.findAll({ ...(filters || {}), userId });
  }

  async canUserAccessProject(userId: string, projectId: string) {
    const uid = String(userId);
    const pid = String(projectId);
    const project = await this.prisma.project.findFirst({
      where: {
        id: pid,
        OR: [
          { leadUserId: uid },
          { managerUserId: uid },
          { members: { some: { userId: uid } } },
          { resourceAssignments: { some: { userId: uid } } },
        ],
      },
      select: { id: true },
    });
    return !!project;
  }

  async canAnyUserAccessProject(userIds: string[], projectId: string) {
    if (!userIds.length) return false;
    const pid = String(projectId);
    const project = await this.prisma.project.findFirst({
      where: {
        id: pid,
        OR: [
          { leadUserId: { in: userIds } },
          { managerUserId: { in: userIds } },
          { members: { some: { userId: { in: userIds } } } },
          { resourceAssignments: { some: { userId: { in: userIds } } } },
        ],
      },
      select: { id: true },
    });
    return !!project;
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        Portfolio: { select: { id: true, name: true } },
        milestones: {
          orderBy: { plannedDate: 'asc' },
        },
      },
    });
    if (!project) throw new NotFoundException(`Project with ID ${id} not found`);
    return project;
  }

  async create(data: Prisma.ProjectCreateInput): Promise<Project> {
    // actualCost and related financial rollups are derived from Financials entries (COST/EXPENSE/FUNDING/ALLOCATION)
    // and must not be client-authored.
    const sanitized: any = { ...(data as any) };
    delete sanitized.actualCost;
    delete sanitized.totalFunding;
    delete sanitized.costBalance;
    delete sanitized.budgetHealth;

    const isJira = !!(data as any)?.jiraKey;
    const budgetedCost = (data as any)?.budgetedCost;
    if (!isJira && (budgetedCost == null || Number(budgetedCost) <= 0)) {
      throw new BadRequestException('budgetedCost is required for internal projects');
    }
    const portfolioId = (data as any)?.portfolioId ? String((data as any).portfolioId) : null;
    if (!isJira && portfolioId) {
      await this.validatePortfolioAllocation(portfolioId, null, Number(budgetedCost || 0));
    }
    return this.prisma.project.create({
      data: sanitized,
      include: { Portfolio: { select: { id: true, name: true } } },
    });
  }

  async update(id: string, data: Prisma.ProjectUpdateInput): Promise<Project> {
    try {
      // actualCost and related financial rollups are derived from Financials entries (COST/EXPENSE/FUNDING/ALLOCATION)
      // and must not be client-authored.
      const sanitized: any = { ...(data as any) };
      delete sanitized.actualCost;
      delete sanitized.totalFunding;
      delete sanitized.costBalance;
      delete sanitized.budgetHealth;

      // If budgetedCost or portfolioId are being updated, enforce portfolio allocation.
      const existing = await this.prisma.project.findUnique({ where: { id }, select: { id: true, portfolioId: true, budgetedCost: true, jiraKey: true } });
      if (!existing) throw new NotFoundException(`Project with ID ${id} not found`);

      const isJira = !!existing.jiraKey;
      const nextPortfolioIdRaw =
        sanitized?.portfolioId && typeof sanitized?.portfolioId === 'object' && 'set' in sanitized?.portfolioId
          ? String((sanitized.portfolioId as any).set || '')
          : sanitized?.portfolioId != null
            ? String(sanitized.portfolioId)
            : existing.portfolioId
              ? String(existing.portfolioId)
              : null;

      const nextBudgetedRaw =
        sanitized?.budgetedCost && typeof sanitized?.budgetedCost === 'object' && 'set' in sanitized?.budgetedCost
          ? Number((sanitized.budgetedCost as any).set || 0)
          : sanitized?.budgetedCost != null
            ? Number(sanitized.budgetedCost)
            : Number(existing.budgetedCost || 0);

      if (!isJira && nextPortfolioIdRaw) {
        await this.validatePortfolioAllocation(nextPortfolioIdRaw, String(id), Number(nextBudgetedRaw || 0));
      }

      return await this.prisma.project.update({
        where: { id },
        data: sanitized,
        include: { Portfolio: { select: { id: true, name: true } } },
      });
    } catch (e: any) {
      if (e?.status && (e.status === 400 || e.status === 404)) throw e;
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Project> {
    try {
      return await this.prisma.project.delete({ where: { id } });
    } catch {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
  }

  async getSubprojects(parentProjectId: string): Promise<Project[]> {
    return this.prisma.project.findMany({
      where: {
        customFields: {
          path: ['parentProjectId'],
          equals: parentProjectId,
        },
      },
      include: {
        Portfolio: { select: { id: true, name: true } },
      },
      orderBy: [{ updatedAt: 'desc' }],
    });
  }

  async getMembers(projectId: string) {
    return this.prisma.projectMember.findMany({
      where: { projectId },
      include: {
        User: { select: { id: true, email: true, displayName: true, role: true } },
      },
      orderBy: [{ role: 'asc' }, { addedAt: 'asc' }] as any,
    });
  }

  async addMember(projectId: string, input: { userId: string; role?: string; addedBy?: string | null }) {
    const tenantId = requireTenantId();
    const { userId, role, addedBy } = input;
    const pid = String(projectId);
    const uid = String(userId);

    const proj = await this.prisma.project.findUnique({
      where: { id: pid },
      select: { id: true, portfolioId: true },
    });
    if (!proj) throw new NotFoundException(`Project with ID ${pid} not found`);

    await this.prisma.$transaction(async (tx) => {
      // Idempotent: project membership is unique by (projectId, userId)
      await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: pid, userId: uid } },
        update: {
          role: role || undefined,
        },
        create: {
          tenantId,
          projectId: pid,
          userId: uid,
          role: role || 'member',
          addedBy: addedBy || undefined,
        },
      });

      // Auto-enroll in the parent portfolio whenever someone is added to a project.
      if (proj.portfolioId) {
        await tx.portfolioMember.upsert({
          where: { portfolioId_userId: { portfolioId: String(proj.portfolioId), userId: uid } },
          update: {},
          create: { tenantId, portfolioId: String(proj.portfolioId), userId: uid, role: 'member' },
        });
      }
    });

    return this.getMembers(pid);
  }

  async updateMember(projectId: string, memberId: string, data: { role?: string }) {
    await this.prisma.projectMember.update({
      where: { id: memberId },
      data: {
        role: data.role,
      },
    });
    return this.getMembers(projectId);
  }

  async removeMember(projectId: string, memberId: string) {
    await this.prisma.projectMember.delete({ where: { id: memberId } });
    return this.getMembers(projectId);
  }

  async upsertJiraProject(input: { jiraKey: string; name: string; portfolioId?: string | null }) {
    const jiraKey = String(input.jiraKey || '').trim();
    if (!jiraKey) throw new NotFoundException('jiraKey is required');

    return this.prisma.project.upsert({
      where: { jiraKey },
      create: {
        jiraKey,
        name: input.name,
        status: 'PLANNING',
        priority: 'MEDIUM',
        tags: ['jira'],
        portfolioId: input.portfolioId || undefined,
      } as any,
      update: {
        name: input.name,
        portfolioId: input.portfolioId || null,
      } as any,
      include: {
        Portfolio: { select: { id: true, name: true } },
      },
    });
  }

  async getMilestones(projectId: string) {
    return this.prisma.milestone.findMany({
      where: { projectId },
      orderBy: { plannedDate: 'asc' },
    });
  }

  async createMilestone(projectId: string, data: { name: string; description?: string; status?: string; plannedDate: string; percentComplete?: number }) {
    const tenantId = requireTenantId();
    // Verify project exists
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) throw new NotFoundException(`Project with ID ${projectId} not found`);

    return this.prisma.milestone.create({
      data: {
        tenantId,
        projectId,
        name: data.name,
        description: data.description || null,
        status: (data.status as MilestoneStatus) || 'NOT_STARTED',
        plannedDate: new Date(data.plannedDate),
        percentComplete: data.percentComplete ?? 0,
      },
    });
  }

  async updateMilestone(projectId: string, milestoneId: string, data: { name?: string; description?: string; status?: string; plannedDate?: string; actualDate?: string; percentComplete?: number }) {
    // Verify milestone belongs to project
    const milestone = await this.prisma.milestone.findFirst({
      where: { id: milestoneId, projectId },
      select: { id: true },
    });
    if (!milestone) throw new NotFoundException(`Milestone with ID ${milestoneId} not found for project ${projectId}`);

    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description || null;
    if (data.status !== undefined) updateData.status = data.status as MilestoneStatus;
    if (data.plannedDate !== undefined) updateData.plannedDate = new Date(data.plannedDate);
    if (data.actualDate !== undefined) updateData.actualDate = data.actualDate ? new Date(data.actualDate) : null;
    if (data.percentComplete !== undefined) updateData.percentComplete = data.percentComplete;

    return this.prisma.milestone.update({
      where: { id: milestoneId },
      data: updateData,
    });
  }

  async removeMilestone(projectId: string, milestoneId: string) {
    // Verify milestone belongs to project
    const milestone = await this.prisma.milestone.findFirst({
      where: { id: milestoneId, projectId },
      select: { id: true },
    });
    if (!milestone) throw new NotFoundException(`Milestone with ID ${milestoneId} not found for project ${projectId}`);

    return this.prisma.milestone.delete({
      where: { id: milestoneId },
    });
  }
}


