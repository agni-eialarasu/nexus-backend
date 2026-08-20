import { Body, Controller, Delete, ForbiddenException, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { UserRole, UserStatus } from '@prisma/client';
import { UsersService } from './users.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { getTenantContext } from '../tenant/tenant-context';
import { ViewMode } from './permissions.constants';

const VIEW_MODE_RANK: Record<ViewMode, number> = {
  single: 1,
  team: 2,
  global: 3,
};

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('ensure')
  ensure(@Req() req: any, @Body() body: { email?: string }) {
    const email = body?.email || req?.user?.email || '';
    return this.usersService.ensureByEmail(String(email));
  }

  @Get('me')
  async me(@Req() req: any) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const hasReports = await this.usersService.hasDirectReports(me.id, (me as any).tenantId);
    return { ...me, hasReports };
  }

  @Get('me/permissions')
  async myPermissions(@Req() req: any) {
    const user = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    return {
      permissions: user.permissions,
      isOrgAdmin: (user as any).isOrgAdmin,
    };
  }

  @Put('me')
  async updateMe(
    @Req() req: any,
    @Body() body: { username?: string | null; displayName?: string | null; firstName?: string | null; lastName?: string | null },
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const data: Prisma.UserUpdateInput = {
      username: body.username ?? undefined,
      displayName: body.displayName ?? undefined,
      firstName: body.firstName ?? undefined,
      lastName: body.lastName ?? undefined,
    };
    return this.usersService.update(me.id, data);
  }

  @Post('me/set-manager')
  async setMyManager(
    @Req() req: any,
    @Body() body: { managerId: string },
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    // Only allow if user has no manager set and is not org admin
    if ((me as any).isOrgAdmin) {
      throw new ForbiddenException('Org admins do not need to set a manager');
    }
    if ((me as any).managerId) {
      throw new ForbiddenException('Manager already set. Contact your org admin to change it.');
    }
    return this.usersService.setManager(me.id, body.managerId);
  }

  @Get('org-chart')
  async getOrgChart(@Req() req: any, @Query('scope') scope?: string) {
    // Any authenticated user can see the org chart (needed for manager dropdown)
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const ctx = getTenantContext();
    if (!ctx?.tenantId) throw new ForbiddenException('Tenant context missing');
    if ((me as any).isOrgAdmin || scope !== 'managed') {
      return this.usersService.getOrgChart(ctx.tenantId);
    }
    const subordinates = await this.usersService.getSubordinateIds(me.id);
    if (!subordinates.length) return [];
    return this.usersService.getOrgChart(ctx.tenantId, subordinates);
  }

  @Put(':id/manager')
  async setUserManager(
    @Req() req: any,
    @Param('id') userId: string,
    @Body() body: { managerId: string | null },
  ) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (!(dbUser as any).isOrgAdmin) throw new ForbiddenException('Org admin only');
    return this.usersService.setManager(userId, body.managerId);
  }

  @Put(':id/permissions')
  async setUserPermissions(
    @Req() req: any,
    @Param('id') userId: string,
    @Body() body: { pages: Record<string, ViewMode> },
  ) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if ((dbUser as any).isOrgAdmin) {
      return this.usersService.updatePermissions(userId, body.pages);
    }
    if (String(dbUser.id) === String(userId)) {
      throw new ForbiddenException('Cannot change your own permissions');
    }
    const subordinates = await this.usersService.getSubordinateIds(dbUser.id);
    if (!subordinates.includes(String(userId))) {
      throw new ForbiddenException('Not allowed');
    }

    const requestorPages = ((dbUser as any)?.permissions?.pages || {}) as Record<string, ViewMode>;
    const target = await this.usersService.findOne(String(userId));
    const existingPages = ((target as any)?.permissions?.pages || {}) as Record<string, ViewMode>;
    const nextPages: Record<string, ViewMode> = { ...existingPages };

    Object.entries(body.pages || {}).forEach(([page, desiredMode]) => {
      const requestorMode = requestorPages[page];
      if (!requestorMode) {
        // Requestor cannot grant or change a page they do not have.
        if (existingPages[page] !== desiredMode) {
          throw new ForbiddenException(`Not allowed to change ${page} permissions`);
        }
        return;
      }
      if (VIEW_MODE_RANK[desiredMode] > VIEW_MODE_RANK[requestorMode]) {
        throw new ForbiddenException(`Not allowed to grant ${desiredMode} for ${page}`);
      }
      nextPages[page] = desiredMode;
    });
    Object.keys(requestorPages).forEach((page) => {
      if (!(page in (body.pages || {}))) {
        delete nextPages[page];
      }
    });

    return this.usersService.updatePermissions(userId, nextPages);
  }

  @Get('roles')
  async getRoles(@Req() req: any) {
    await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const ctx = getTenantContext();
    if (!ctx?.tenantId) throw new ForbiddenException('Tenant context missing');
    return this.usersService.getTenantRoles(ctx.tenantId);
  }

  @Post('roles')
  async createRole(@Req() req: any, @Body() body: { name: string }) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (!(dbUser as any).isOrgAdmin) throw new ForbiddenException('Org admin only');
    const ctx = getTenantContext();
    if (!ctx?.tenantId) throw new ForbiddenException('Tenant context missing');
    return this.usersService.createTenantRole(ctx.tenantId, body.name);
  }

  @Put('roles/:id/permissions')
  async updateRolePermissions(
    @Req() req: any,
    @Param('id') roleId: string,
    @Body() body: { pages: Record<string, boolean>; canEdit: Record<string, boolean> },
  ) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (!(dbUser as any).isOrgAdmin) throw new ForbiddenException('Org admin only');
    return this.usersService.updateRolePermissions(roleId, body);
  }

  @Delete('roles/:id')
  async deleteRole(@Req() req: any, @Param('id') roleId: string) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (!(dbUser as any).isOrgAdmin) throw new ForbiddenException('Org admin only');
    return this.usersService.deleteRole(roleId);
  }

  @Put('me/role')
  async setMyRole(@Req() req: any, @Body() body: { tenantRoleId: string | null }) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    return this.usersService.setUserRole(me.id, body.tenantRoleId);
  }

  @Put(':id/role')
  async setUserRole(
    @Req() req: any,
    @Param('id') userId: string,
    @Body() body: { tenantRoleId: string | null },
  ) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (!(dbUser as any).isOrgAdmin) throw new ForbiddenException('Org admin only');
    return this.usersService.setUserRole(userId, body.tenantRoleId);
  }

  @Get()
  async findAll(
    @Query('role') role?: UserRole,
    @Query('status') status?: UserStatus,
    @Query('department') department?: string,
    @Query('scopePage') scopePage?: string,
    @Req() req?: any,
  ) {
    const dbUser = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if ((dbUser as any).isOrgAdmin) {
      return this.usersService.findAll({ role, status, department });
    }
    const page = String(scopePage || 'team');
    const viewMode = (dbUser as any)?.permissions?.pages?.[page];
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(dbUser.id, viewMode, String((dbUser as any).tenantId || ''));
    if (allowed === 'all') {
      return this.usersService.findAll({ role, status, department });
    }
    return this.usersService.findAll({ role, status, department, userIds: allowed as string[] });
  }
}
