import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Discussion } from '@prisma/client';
import { requireTenantId } from '../tenant/tenant.util';

@Injectable()
export class DiscussionsService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.DiscussionCreateInput): Promise<Discussion> {
    // Prisma middleware injects tenantId at runtime; set it here so TS compiles cleanly.
    (data as any).tenantId = (data as any).tenantId || requireTenantId();
    return this.prisma.discussion.create({
      data,
      include: {
        Posts: {
          include: {
            User: { select: { id: true, email: true, displayName: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async findAll(filters?: {
    projectId?: string;
    portfolioId?: string;
    requestId?: string;
    creatorId?: string;
    entityType?: string;
    entityId?: string;
  }): Promise<Discussion[]> {
    const where: Prisma.DiscussionWhereInput = {};

    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.portfolioId) where.portfolioId = filters.portfolioId;
    if (filters?.requestId) where.requestId = filters.requestId;
    if (filters?.creatorId) where.creatorId = filters.creatorId;
    if (filters?.entityType) where.entityType = filters.entityType;
    if (filters?.entityId) where.entityId = filters.entityId;

    return this.prisma.discussion.findMany({
      where,
      include: {
        Posts: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: {
            User: { select: { id: true, email: true, displayName: true } },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string): Promise<Discussion> {
    const discussion = await this.prisma.discussion.findUnique({
      where: { id },
      include: {
        Posts: {
          orderBy: { createdAt: 'asc' },
          include: {
            User: { select: { id: true, email: true, displayName: true } },
            Replies: true,
          },
        },
      },
    });

    if (!discussion) {
      throw new NotFoundException(`Discussion with ID ${id} not found`);
    }

    return discussion;
  }

  async update(id: string, data: Prisma.DiscussionUpdateInput): Promise<Discussion> {
    try {
      return await this.prisma.discussion.update({
        where: { id },
        data,
        include: {
          Posts: {
            take: 10,
            orderBy: { createdAt: 'desc' },
            include: {
              User: { select: { id: true, email: true, displayName: true } },
            },
          },
        },
      });
    } catch (error) {
      throw new NotFoundException(`Discussion with ID ${id} not found`);
    }
  }

  async remove(id: string): Promise<Discussion> {
    try {
      return await this.prisma.discussion.delete({
        where: { id },
      });
    } catch (error) {
      throw new NotFoundException(`Discussion with ID ${id} not found`);
    }
  }

  // Get discussions for a specific entity (project, portfolio, etc.)
  async getEntityDiscussions(entityType: string, entityId: string) {
    const type = (entityType || '').toLowerCase();
    if (type === 'project') return this.findAll({ projectId: entityId });
    if (type === 'portfolio') return this.findAll({ portfolioId: entityId });
    if (type === 'request') return this.findAll({ requestId: entityId });
    return this.findAll({ entityType: type, entityId });
  }

  async ensureEntityDiscussion(entityType: string, entityId: string, title: string, creatorId?: string) {
    const tenantId = requireTenantId();
    const type = String(entityType || '').toLowerCase();
    const id = String(entityId || '').trim();
    if (!type || !id) {
      throw new NotFoundException('entityType and entityId are required');
    }

    const existing = await this.prisma.discussion.findFirst({
      where: { entityType: type, entityId: id, title },
      include: {
        Posts: {
          orderBy: { createdAt: 'asc' },
          include: { User: { select: { id: true, email: true, displayName: true } } },
        },
      },
    });
    if (existing) return existing;

    const data: any = {
      tenantId,
      title,
      entityType: type,
      entityId: id,
      creatorId: creatorId || null,
      isPinned: true,
    };
    // Keep legacy columns populated for common entity types
    if (type === 'project') data.projectId = id;
    if (type === 'portfolio') data.portfolioId = id;
    if (type === 'request') data.requestId = id;

    return this.prisma.discussion.create({
      data,
      include: {
        Posts: {
          orderBy: { createdAt: 'asc' },
          include: { User: { select: { id: true, email: true, displayName: true } } },
        },
      },
    });
  }

  async addPost(discussionId: string, body: { userId: string; content: string; parentId?: string | null }) {
    const tenantId = requireTenantId();
    const discussion = await this.prisma.discussion.findUnique({ where: { id: discussionId } });
    if (!discussion) throw new NotFoundException(`Discussion with ID ${discussionId} not found`);
    if ((discussion as any).isLocked) throw new NotFoundException('Discussion is locked');

    const userId = String(body.userId || '').trim();
    const content = String(body.content || '').trim();
    if (!userId) throw new NotFoundException('userId is required');
    if (!content) throw new NotFoundException('content is required');

    const post = await this.prisma.discussionPost.create({
      data: {
        tenantId,
        discussionId,
        userId,
        content,
        parentId: body.parentId ? String(body.parentId) : null,
      },
      include: { User: { select: { id: true, email: true, displayName: true } } },
    });

    return post;
  }

  // Get recent discussions across the platform
  async getRecentDiscussions(limit: number = 20, entityType?: string) {
    const where: Prisma.DiscussionWhereInput = {};
    if (entityType) {
      const t = entityType.toLowerCase();
      if (t === 'project') where.projectId = { not: null };
      if (t === 'portfolio') where.portfolioId = { not: null };
      if (t === 'request') where.requestId = { not: null };
    }

    return this.prisma.discussion.findMany({
      where,
      include: {
        Posts: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: { User: { select: { id: true, email: true, displayName: true } } },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
      take: limit,
    });
  }

  // Get discussion statistics
  async getDiscussionStats(entityType?: string, entityId?: string) {
    // Schema doesn't have polymorphic entityType/entityId; provide basic stats
    if (entityType && entityId) {
      const t = entityType.toLowerCase();
      const where: Prisma.DiscussionWhereInput =
        t === 'project' ? { projectId: entityId } : t === 'portfolio' ? { portfolioId: entityId } : t === 'request' ? { requestId: entityId } : {};
      const total = await this.prisma.discussion.count({ where });
      return { total };
    }

    const [total, projects, portfolios, requests] = await Promise.all([
      this.prisma.discussion.count(),
      this.prisma.discussion.count({ where: { projectId: { not: null } } }),
      this.prisma.discussion.count({ where: { portfolioId: { not: null } } }),
      this.prisma.discussion.count({ where: { requestId: { not: null } } }),
    ]);

    return { total, byType: { project: projects, portfolio: portfolios, request: requests } };
  }
}
