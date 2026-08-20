import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, ProjectTemplate } from '@prisma/client';
import { requireTenantId } from '../tenant/tenant.util';

const addDays = (d: Date, days: number) => {
  const next = new Date(d);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const cardStatusForColumn = (columnId?: string | null) => {
  const c = String(columnId || '').toLowerCase();
  if (c.includes('backlog')) return 'BACKLOG';
  if (c.includes('progress')) return 'IN_PROGRESS';
  if (c.includes('review')) return 'IN_REVIEW';
  if (c.includes('done')) return 'DONE';
  return 'TODO';
};

@Injectable()
export class TemplatesService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.ProjectTemplateCreateInput): Promise<ProjectTemplate> {
    return this.prisma.projectTemplate.create({
      data,
    });
  }

  async findAll(filters?: {
    category?: string;
    isActive?: boolean;
    createdBy?: string;
    userIds?: string[];
  }): Promise<ProjectTemplate[]> {
    const where: Prisma.ProjectTemplateWhereInput = {};

    if (filters?.category) where.category = filters.category;
    if (filters?.isActive !== undefined) where.isActive = filters.isActive;
    if (filters?.createdBy) where.createdBy = filters.createdBy;
    if (filters?.userIds && !filters.createdBy) {
      if (filters.userIds.length === 0) return [];
      where.OR = [
        { createdBy: { in: filters.userIds } },
        { createdBy: null },
      ];
    }

    return this.prisma.projectTemplate.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<ProjectTemplate> {
    const template = await this.prisma.projectTemplate.findUnique({
      where: { id },
    });

    if (!template) {
      throw new NotFoundException(`Project template with ID ${id} not found`);
    }

    return template;
  }

  async update(id: string, data: Prisma.ProjectTemplateUpdateInput): Promise<ProjectTemplate> {
    try {
      return await this.prisma.projectTemplate.update({
        where: { id },
        data,
      });
    } catch (error) {
      throw new NotFoundException(`Project template with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<ProjectTemplate> {
    try {
      return await this.prisma.projectTemplate.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Project template with ID ${id} not found`);
    }
  }

  // Create a project from a template
  async createProjectFromTemplate(
    templateId: string,
    projectData: {
      name: string;
      portfolioId: string;
      targetStartDate?: Date;
      targetEndDate?: Date;
    },
  ) {
    const template = await this.findOne(templateId);

    const td = (template as any).templateData as any;
    const templateData = (td && typeof td === 'object') ? td : {};

    const start = projectData.targetStartDate || new Date();
    const end = projectData.targetEndDate;

    return this.prisma.$transaction(async (tx) => {
      const mergeProjectCustomFields = async (projectId: string, patch: Record<string, any>) => {
        const current = await tx.project.findUnique({
          where: { id: projectId },
          select: { customFields: true },
        });
        const base =
          current?.customFields && typeof current.customFields === 'object'
            ? (current.customFields as any)
            : {};
        const merged = { ...base, ...patch };
        await tx.project.update({
          where: { id: projectId },
          data: { customFields: merged as any } as any,
        });
      };

      const resolveCreatorUserId = async () => {
        const candidate = (template as any).createdBy ? String((template as any).createdBy) : '';
        if (candidate) {
          const u = await tx.user.findUnique({ where: { id: candidate } }).catch(() => null);
          if (u?.id) return u.id;
        }
        const anyUser = await tx.user.findFirst({ select: { id: true } });
        return anyUser?.id || null;
      };

      const creatorUserId = await resolveCreatorUserId();
      const tenantId = requireTenantId();

      const applyPermissions = async (projectId: string) => {
        if (!(template as any).includePermissions) return;
        const members = Array.isArray(templateData.permissions?.members) ? templateData.permissions.members : null;
        const fallback = creatorUserId ? [{ userId: creatorUserId, role: 'lead' }] : [];
        const raw = (members || fallback).filter((m: any) => m?.userId);
        if (raw.length === 0) return;

        const ids = Array.from(new Set(raw.map((m: any) => String(m.userId)))) as string[];
        const existing = await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true } });
        const existingIds = new Set(existing.map((u) => u.id));

        const data = raw
          .filter((m: any) => existingIds.has(String(m.userId)))
          .map((m: any) => ({
            projectId,
            userId: String(m.userId),
            role: m.role ? String(m.role) : 'member',
            addedBy: creatorUserId || undefined,
          }));

        if (data.length === 0) return;
        await tx.projectMember.createMany({ data: data as any, skipDuplicates: true });
      };

      const applyNotes = async (projectId: string, projectName: string) => {
        if (!(template as any).includeNotes) return;
        if (!creatorUserId) return;

        const notes: string[] = Array.isArray(templateData.notes) ? templateData.notes.map((n: any) => String(n)) : [];
        const discussion = await tx.discussion.create({
          data: {
            tenantId,
            title: `${projectName} — Notes`,
            projectId,
            creatorId: creatorUserId,
            isPinned: true,
          },
        });

        const initial = notes.length
          ? notes.join('\n\n')
          : `Created from template "${template.name}". Use this thread for kickoff notes, decisions, and links.`;

        await tx.discussionPost.create({
          data: {
            tenantId,
            discussionId: discussion.id,
            userId: creatorUserId,
            content: initial,
          },
        });
      };

      const applyFiles = async (projectId: string, projectName: string) => {
        if (!(template as any).includeFiles) return;
        if (!creatorUserId) return;

        const files = Array.isArray(templateData.files) ? templateData.files : [];
        // No file/document model in Prisma yet; store placeholders as customFields and a visible discussion thread.
        await mergeProjectCustomFields(projectId, {
          ...(templateData.customFields || {}),
          filePlaceholders: files.map((f: any) => ({
            name: String(f.name || 'Untitled'),
            type: f.type ? String(f.type) : undefined,
            url: f.url ? String(f.url) : undefined,
            addedAt: new Date().toISOString(),
            source: 'template',
          })),
        });

        const discussion = await tx.discussion.create({
          data: {
            tenantId,
            title: `${projectName} — Files`,
            projectId,
            creatorId: creatorUserId,
            isPinned: true,
          },
        });

        const body =
          files.length > 0
            ? files.map((f: any) => `- ${String(f.name || 'Untitled')}${f.url ? ` (${String(f.url)})` : ''}`).join('\n')
            : '- Project charter\n- Requirements doc\n- Release checklist\n';

        await tx.discussionPost.create({
          data: {
            tenantId,
            discussionId: discussion.id,
            userId: creatorUserId,
            content: body,
          },
        });
      };

      const applyResourcesAndPlanning = async (projectId: string, startDate: Date) => {
        if (!(template as any).includeResources && !(template as any).includeResourcePlanning) return;

        const assignments = Array.isArray(templateData.resources?.assignments) ? templateData.resources.assignments : [];
        const data = assignments
          .filter((a: any) => a?.userId)
          .map((a: any) => ({
            userId: String(a.userId),
            projectId,
            role: a.role ? String(a.role) : 'Contributor',
            hoursAllocated: a.hoursAllocated != null ? Number(a.hoursAllocated) : 40,
            hoursActual: undefined,
            startDate: a.startOffsetDays != null ? addDays(startDate, Number(a.startOffsetDays)) : startDate,
            endDate: a.endOffsetDays != null ? addDays(startDate, Number(a.endOffsetDays)) : undefined,
            status: (a.status || 'PLANNED') as any,
            notes: a.notes ? String(a.notes) : 'Created from template',
          }));

        if ((template as any).includeResources && data.length > 0) {
          // Create assignments for existing users only
          const ids = Array.from(new Set(data.map((d: any) => String(d.userId)))) as string[];
          const existing = await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true } });
          const existingIds = new Set(existing.map((u) => u.id));
          const filtered = data.filter((d: any) => existingIds.has(d.userId));
          if (filtered.length) {
            await tx.resourceAssignment.createMany({ data: filtered as any });
          }
        }

        if ((template as any).includeResourcePlanning) {
          // Keep capacity plan roughly consistent by recalculating current-month allocations for any involved users.
          const now = new Date();
          const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
          const userIds = Array.from(new Set(data.map((d: any) => String(d.userId)))) as string[];
          for (const userId of userIds) {
            const active = await tx.resourceAssignment.findMany({
              where: {
                userId,
                startDate: { lte: now },
                OR: [{ endDate: null }, { endDate: { gte: now } }],
              },
            });
            const totalCapacity = 160;
            const allocated = active.reduce((sum, a: any) => sum + (a.hoursAllocated || 0), 0);
            const available = Math.max(totalCapacity - allocated, 0);
            await tx.capacityPlan.upsert({
              where: { userId_month: { userId, month } },
              create: { userId, month, totalCapacity, allocated, available, approved: allocated } as any,
              update: { allocated, available, approved: allocated } as any,
            });
          }

          await mergeProjectCustomFields(projectId, { resourcePlanningEnabled: true });
        }
      };

      const applyStaffingRequests = async (projectId: string, projectName: string) => {
        if (!(template as any).includeStaffingRequests) return;
        if (!creatorUserId) return;

        const staffing = Array.isArray(templateData.staffingRequests) ? templateData.staffingRequests : [];
        const defaults = [
          { title: 'Staffing: 1 Engineer', description: 'Need 1 engineer for delivery.' },
          { title: 'Staffing: QA support', description: 'Need QA support for testing window.' },
        ];

        const items = (staffing.length ? staffing : defaults).map((s: any, idx: number) => ({
          id: s.id ? String(s.id) : undefined,
          title: String(s.title || `Staffing request ${idx + 1}`),
          description: String(s.description || ''),
          requestType: 'Staffing',
          status: 'SUBMITTED' as any,
          priority: (s.priority || 'MEDIUM') as any,
          ownerId: creatorUserId,
          creatorId: creatorUserId,
          department: s.department ? String(s.department) : 'PMO',
          projectId,
          metadata: {
            staffingRequest: true,
            projectId,
            projectName,
            roles: s.roles || undefined,
            headcount: s.headcount || undefined,
            notes: s.notes || undefined,
          } as any,
          submittedDate: new Date(),
        }));

        for (const item of items) {
          await tx.request.create({ data: item as any });
        }
      };

      const createKanbanBoardAndCards = async (projectId: string, projectName: string, startDate: Date) => {
        if (!(template as any).includeTasks) return null;
        const columns: string[] = Array.isArray(templateData.board?.columns)
          ? templateData.board.columns.map((c: any) => String(c))
          : ['Backlog', 'In Progress', 'Review', 'Done'];

        const board = await tx.board.create({
          data: {
            projectId,
            name: templateData.board?.name ? String(templateData.board.name) : `${projectName} Board`,
            type: 'KANBAN',
            columns: { columns } as any,
          } as any,
        });

        const rawCards = Array.isArray(templateData.cards) ? templateData.cards : Array.isArray(templateData.tasks) ? templateData.tasks : null;
        const defaultCards = [
          { title: 'Kickoff + stakeholder alignment', columnId: 'Backlog', dueInDays: 7, tags: ['planning'] },
          { title: 'Requirements & scope', columnId: 'In Progress', dueInDays: 14, tags: ['analysis'] },
          { title: 'Build + testing', columnId: 'Review', dueInDays: 30, tags: ['delivery'] },
          { title: 'Go-live checklist', columnId: 'Done', dueInDays: 45, tags: ['release'] },
        ];

        const toCreate = (rawCards || defaultCards).map((c: any, idx: number) => {
          const columnId = c.columnId ? String(c.columnId) : (columns[0] || 'Backlog');
          const status = c.status ? String(c.status) : cardStatusForColumn(columnId);
          return {
            boardId: board.id,
            title: String(c.title || c.name || `Task ${idx + 1}`),
            description: c.description ? String(c.description) : undefined,
            status: status as any,
            columnId,
            tags: Array.isArray(c.tags) ? c.tags.map((t: any) => String(t)) : [],
            position: Number(c.position ?? idx),
            dueDate: c.dueDate ? new Date(c.dueDate) : (c.dueInDays != null ? addDays(startDate, Number(c.dueInDays)) : undefined),
            assigneeId: c.assigneeId ? String(c.assigneeId) : undefined,
          };
        });

        await Promise.all(
          toCreate.map((c: any) =>
            tx.kanbanCard.create({
              data: c,
            }),
          ),
        );

        return board;
      };

      const createMilestones = async (projectId: string, startDate: Date) => {
        if (!(template as any).includeMilestones) return;
        const ms = Array.isArray(templateData.milestones) ? templateData.milestones : null;
        const defaultMilestones = [
          { name: 'Kickoff', offsetDays: 7, status: 'NOT_STARTED' },
          { name: 'Build complete', offsetDays: 30, status: 'NOT_STARTED' },
          { name: 'Launch', offsetDays: 60, status: 'NOT_STARTED' },
        ];
        const milestonesToCreate = (ms || defaultMilestones).map((m: any, idx: number) => ({
          projectId,
          name: String(m.name || `Milestone ${idx + 1}`),
          description: m.description ? String(m.description) : undefined,
          status: (m.status || 'NOT_STARTED') as any,
          plannedDate: addDays(startDate, Number(m.offsetDays ?? m.plannedOffsetDays ?? (idx + 1) * 14)),
          percentComplete: Number(m.percentComplete ?? 0),
        }));

        await Promise.all(
          milestonesToCreate.map((m: any) =>
            tx.milestone.create({
              data: m,
            }),
          ),
        );
      };

      const applyAllToggles = async (projectId: string, projectName: string, startDate: Date) => {
        // order matters a bit (project exists, then create attached artifacts)
        await applyPermissions(projectId);
        await createMilestones(projectId, startDate);
        await createKanbanBoardAndCards(projectId, projectName, startDate);
        await applyNotes(projectId, projectName);
        await applyFiles(projectId, projectName);
        await applyResourcesAndPlanning(projectId, startDate);
        await applyStaffingRequests(projectId, projectName);
      };

      // Base project
      const project = await tx.project.create({
        data: {
          name: projectData.name,
          description: template.description,
          status: 'PLANNING',
          priority: 'MEDIUM',
          tags: Array.isArray(templateData.tags) ? templateData.tags : ['template', String(template.name || 'template')],
          portfolioId: projectData.portfolioId,
          startDate: start,
          plannedEndDate: end,
          customFields: {
            createdFromTemplateId: template.id,
            createdFromTemplateName: template.name,
            templateDataVersion: templateData.version || 1,
            templateSections: {
              notes: !!(template as any).includeNotes,
              files: !!(template as any).includeFiles,
              team: !!(template as any).includePermissions,
              resources: !!(template as any).includeResources,
              resourcePlanning: !!(template as any).includeResourcePlanning,
              subprojects: !!(template as any).includeSubprojects,
              staffing: !!(template as any).includeStaffingRequests,
              tasks: !!(template as any).includeTasks,
              milestones: !!(template as any).includeMilestones,
            },
          } as any,
        } as any,
      });

      // Always create a pinned discussion board for the project (even if includeNotes is off)
      if (creatorUserId) {
        const discussion = await tx.discussion.create({
          data: {
            tenantId,
            title: `${project.name} — Discussion`,
            projectId: project.id,
            entityType: 'project',
            entityId: project.id,
            creatorId: creatorUserId,
            isPinned: true,
          } as any,
        });
        await tx.discussionPost.create({
          data: {
            tenantId,
            discussionId: discussion.id,
            userId: creatorUserId,
            content: `Created from template "${template.name}". Use this board for decisions, questions, and updates.`,
          } as any,
        });
      }

      // Apply all toggles to main project
      await applyAllToggles(project.id, project.name, start);

      // Subprojects (modeled as additional projects linked via customFields since schema has no parentProjectId)
      if ((template as any).includeSubprojects) {
        const subs = Array.isArray(templateData.subprojects) ? templateData.subprojects : [];
        // IMPORTANT: don't auto-create default subprojects. Only create subprojects if the template explicitly defines them.
        const list = subs.map((s: any, idx: number) => ({
          name: String(s.name || `Subproject ${idx + 1}`),
          description: s.description ? String(s.description) : undefined,
          startOffsetDays: Number(s.startOffsetDays ?? s.offsetDays ?? 0),
        }));

        for (const sp of list) {
          const child = await tx.project.create({
            data: {
              name: `${project.name} — ${sp.name}`,
              description: sp.description,
              status: 'PLANNING',
              priority: 'MEDIUM',
              tags: ['subproject', 'template'],
              portfolioId: projectData.portfolioId,
              startDate: addDays(start, sp.startOffsetDays),
              plannedEndDate: end,
              customFields: {
                parentProjectId: project.id,
                parentProjectName: project.name,
                createdFromTemplateId: template.id,
                createdFromTemplateName: template.name,
                templateDataVersion: templateData.version || 1,
                templateSections: {
                  notes: !!(template as any).includeNotes,
                  files: !!(template as any).includeFiles,
                  team: !!(template as any).includePermissions,
                  resources: !!(template as any).includeResources,
                  resourcePlanning: !!(template as any).includeResourcePlanning,
                  subprojects: !!(template as any).includeSubprojects,
                  staffing: !!(template as any).includeStaffingRequests,
                  tasks: !!(template as any).includeTasks,
                  milestones: !!(template as any).includeMilestones,
                },
              } as any,
            } as any,
          });

          // Apply same toggles to subprojects, but allow templateData.subprojectOverrides[*] later if desired.
          await applyAllToggles(child.id, child.name, addDays(start, sp.startOffsetDays));
        }
      }

      return project;
    });
  }

  // Get template statistics
  async getTemplateStats(category?: string, userIds?: string[]) {
    const where: Prisma.ProjectTemplateWhereInput = category ? { category } : {};
    if (userIds) {
      if (userIds.length === 0) {
        return { total: 0, byCategory: {} };
      }
      Object.assign(where, { OR: [{ createdBy: { in: userIds } }, { createdBy: null }] });
    }

    const [total, byCategory] = await Promise.all([
      this.prisma.projectTemplate.count({ where }),
      category
        ? Promise.resolve([])
        : this.prisma.projectTemplate.groupBy({
            by: ['category'],
            where,
            _count: true,
          }),
    ]);

    return {
      total,
      byCategory: byCategory.reduce((acc, item) => {
        acc[item.category || 'UNCATEGORIZED'] = item._count;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  // Get most used templates
  async getMostUsedTemplates(limit: number = 10, userIds?: string[]) {
    const where: Prisma.ProjectTemplateWhereInput = {};
    if (userIds) {
      if (userIds.length === 0) return [];
      where.OR = [
        { createdBy: { in: userIds } },
        { createdBy: null },
      ];
    }
    return this.prisma.projectTemplate.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
    });
  }
}
