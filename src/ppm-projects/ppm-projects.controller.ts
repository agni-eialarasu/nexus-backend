import { Body, Controller, Delete, ForbiddenException, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Prisma, ProjectStatus, ProjectPriority } from '@prisma/client';
import { PpmProjectsService } from './ppm-projects.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { isAdminRequest, canAccessPage, canEditPage } from '../auth/rbac';

@Controller('ppm/projects')
@UseGuards(JwtAuthGuard)
export class PpmProjectsController {
  constructor(
    private readonly ppmProjectsService: PpmProjectsService,
    private readonly usersService: UsersService,
  ) {}

  @Get()
  async findAll(
    @Query('portfolioId') portfolioId?: string,
    @Query('status') status?: ProjectStatus,
    @Query('priority') priority?: ProjectPriority,
    @Query('source') source?: 'jira' | 'internal',
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed === 'all') {
      return this.ppmProjectsService.findAll({ portfolioId, status, priority, source });
    }
    return this.ppmProjectsService.findAll({ portfolioId, status, priority, source, userIds: allowed as string[] } as any);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const ok = allowed === 'all'
      ? true
      : await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], id);
    if (!ok) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.findOne(id);
  }

  @Get(':id/subprojects')
  getSubprojects(@Param('id') id: string) {
    return this.ppmProjectsService.getSubprojects(id);
  }

  @Get(':id/members')
  async getMembers(@Param('id') id: string, @Req() req: any) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const ok = allowed === 'all'
      ? true
      : await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], id);
    if (!ok) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.getMembers(id);
  }

  @Post(':id/members')
  addMember(
    @Param('id') id: string,
    @Body() body: { userId: string; role?: string; addedBy?: string | null },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.addMember(id, body);
  }

  @Put(':id/members/:memberId')
  updateMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() body: { role?: string },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.updateMember(id, memberId, body);
  }

  @Delete(':id/members/:memberId')
  removeMember(@Param('id') id: string, @Param('memberId') memberId: string, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.removeMember(id, memberId);
  }

  @Put('jira/:jiraKey')
  upsertJiraProject(
    @Param('jiraKey') jiraKey: string,
    @Body() body: { name: string; portfolioId?: string | null },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.upsertJiraProject({
      jiraKey,
      name: body.name,
      portfolioId: body.portfolioId,
    });
  }

  @Post()
  create(@Body() data: Prisma.ProjectCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() data: Prisma.ProjectUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.update(id, data);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.remove(id);
  }

  @Get(':id/milestones')
  async getMilestones(@Param('id') id: string, @Req() req: any) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const ok = allowed === 'all'
      ? true
      : await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], id);
    if (!ok) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.getMilestones(id);
  }

  @Post(':id/milestones')
  createMilestone(
    @Param('id') id: string,
    @Body() body: { name: string; description?: string; status?: string; plannedDate: string; percentComplete?: number },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.createMilestone(id, body);
  }

  @Put(':id/milestones/:milestoneId')
  updateMilestone(
    @Param('id') id: string,
    @Param('milestoneId') milestoneId: string,
    @Body() body: { name?: string; description?: string; status?: string; plannedDate?: string; actualDate?: string; percentComplete?: number },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.updateMilestone(id, milestoneId, body);
  }

  @Delete(':id/milestones/:milestoneId')
  removeMilestone(@Param('id') id: string, @Param('milestoneId') milestoneId: string, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.ppmProjectsService.removeMilestone(id, milestoneId);
  }
}


