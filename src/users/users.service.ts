import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, User, UserRole, UserStatus } from '@prisma/client';
import { getTenantContext } from '../tenant/tenant-context';
import { DEFAULT_PAGES, ViewMode } from './permissions.constants';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  private usernameFromEmail(email: string) {
    const e = String(email || '').trim().toLowerCase();
    if (!e.includes('@')) return e;
    return e.split('@')[0];
  }

  private async uniqueUsername(base: string) {
    const raw = String(base || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const seed = raw || 'user';
    for (let i = 0; i < 50; i++) {
      const candidate = i === 0 ? seed : `${seed}${i}`;
      const exists = await this.prisma.user.findFirst({
        where: { username: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    return `${seed}${Date.now()}`;
  }

  async findAll(filters?: {
    role?: UserRole;
    status?: UserStatus;
    department?: string;
    userIds?: string[];
  }): Promise<User[]> {
    const where: Prisma.UserWhereInput = {};
    if (filters?.userIds) {
      if (filters.userIds.length === 0) return [];
      where.id = { in: filters.userIds };
    }
    if (filters?.role) where.role = filters.role;
    if (filters?.status) where.status = filters.status;
    if (filters?.department) where.department = filters.department;

    return this.prisma.user.findMany({
      where,
      orderBy: [{ displayName: 'asc' }, { email: 'asc' }],
    });
  }

  async findOne(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User with ID ${id} not found`);
    return user;
  }

  async update(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    try {
      return await this.prisma.user.update({
        where: { id },
        data,
      });
    } catch {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
  }

  async ensureByEmail(email: string): Promise<User> {
    const e = String(email || '').trim().toLowerCase();
    if (!e || !e.includes('@')) {
      throw new NotFoundException('Valid email is required');
    }

    const existing = await this.prisma.user.findFirst({ where: { email: e }, include: { tenantRole: true } });
    if (existing) {
      if (!existing.username) {
        const uname = await this.uniqueUsername(this.usernameFromEmail(e));
        return this.prisma.user.update({ where: { id: existing.id }, data: { username: uname, displayName: existing.displayName || uname }, include: { tenantRole: true } });
      }
      return existing;
    }

    const ctx = getTenantContext();
    if (!ctx) throw new NotFoundException('Tenant context is required');
    const tenant = await this.prisma.tenant.findUnique({ where: { id: ctx.tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const defaultName = tenant.slug.charAt(0).toUpperCase() + tenant.slug.slice(1);
    const wasUpdated = tenant.updatedAt.getTime() > tenant.createdAt.getTime();
    const needsSetup = tenant.name === defaultName && !wasUpdated;
    if (needsSetup) {
      throw new ForbiddenException('Tenant setup required');
    }

    const uname = await this.uniqueUsername(this.usernameFromEmail(e));
    const userId = `${uname}-${Date.now()}`;

    return this.prisma.user.create({
      data: {
        id: userId,
        email: e,
        username: uname,
        displayName: uname,
        cognitoGroups: [],
        tenantId: ctx.tenantId,
        permissions: { pages: DEFAULT_PAGES },
      },
    });
  }

  async getSubordinateIds(userId: string): Promise<string[]> {
    const rows: Array<{ id: string }> = await this.prisma.$queryRaw`
      WITH RECURSIVE subordinates AS (
        SELECT id FROM "User" WHERE "managerId" = ${userId}
        UNION ALL
        SELECT u.id FROM "User" u
        INNER JOIN subordinates s ON u."managerId" = s.id
      )
      SELECT id FROM subordinates
    `;
    return rows.map(r => r.id);
  }

  async hasDirectReports(userId: string, tenantId?: string): Promise<boolean> {
    const count = await this.prisma.user.count({
      where: {
        managerId: userId,
        ...(tenantId ? { tenantId } : {}),
      },
    });
    return count > 0;
  }

  async getUserIdsForViewMode(
    userId: string,
    viewMode: ViewMode,
    _tenantId: string,
  ): Promise<string[] | 'all'> {
    if (viewMode === 'global') return 'all';
    if (viewMode === 'single') return [userId];
    // team
    const subordinateIds = await this.getSubordinateIds(userId);
    return [userId, ...subordinateIds];
  }

  async setManager(userId: string, managerId: string | null): Promise<User> {
    if (managerId) {
      // Cycle detection: ensure managerId is not userId or a subordinate of userId
      if (managerId === userId) {
        throw new BadRequestException('A user cannot be their own manager');
      }
      const subordinates = await this.getSubordinateIds(userId);
      if (subordinates.includes(managerId)) {
        throw new BadRequestException('Cannot set a subordinate as manager (cycle detected)');
      }
      // Verify manager exists
      await this.findOne(managerId);
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: { managerId },
    });
  }

  async updatePermissions(userId: string, pages: Record<string, ViewMode>): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { permissions: { pages } },
    });
  }

  async getOrgChart(tenantId: string, userIds?: string[]): Promise<Array<{
    id: string;
    email: string;
    displayName: string | null;
    username: string | null;
    managerId: string | null;
    isOrgAdmin: boolean;
    permissions: any;
    tenantRoleId: string | null;
    tenantRole: { id: string; name: string } | null;
  }>> {
    return this.prisma.user.findMany({
      where: { tenantId, ...(userIds ? { id: { in: userIds } } : {}) },
      select: {
        id: true,
        email: true,
        displayName: true,
        username: true,
        managerId: true,
        isOrgAdmin: true,
        permissions: true,
        tenantRoleId: true,
        tenantRole: { select: { id: true, name: true, permissions: true, isDefault: true } },
      },
      orderBy: [{ displayName: 'asc' }, { email: 'asc' }],
    });
  }

  async getTenantRoles(tenantId: string) {
    return this.prisma.tenantRole.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
    });
  }

  async createTenantRole(tenantId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Role name is required');
    return this.prisma.tenantRole.create({
      data: { tenantId, name: trimmed },
    });
  }

  async setUserRole(userId: string, tenantRoleId: string | null) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { tenantRoleId },
    });
  }

  async updateRolePermissions(roleId: string, permissions: { pages: Record<string, boolean>; canEdit: Record<string, boolean> }) {
    return this.prisma.tenantRole.update({
      where: { id: roleId },
      data: { permissions: permissions as any },
    });
  }

  async deleteRole(roleId: string) {
    const role = await this.prisma.tenantRole.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Role not found');
    if ((role as any).isDefault) throw new BadRequestException('Cannot delete a default role');
    // Unassign users from this role first
    await this.prisma.user.updateMany({
      where: { tenantRoleId: roleId },
      data: { tenantRoleId: null },
    });
    return this.prisma.tenantRole.delete({ where: { id: roleId } });
  }
}
