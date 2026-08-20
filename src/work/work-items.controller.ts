import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { WorkItemsService } from './work-items.service';
import { Prisma, WorkItemStatus, WorkItemPriority } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('work-items')
@UseGuards(JwtAuthGuard)
export class WorkItemsController {
  constructor(
    private readonly workItemsService: WorkItemsService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Post()
  create(@Body() createWorkItemDto: Prisma.WorkItemCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.workItemsService.create(createWorkItemDto);
  }

  @Get()
  async findAll(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('assigneeId') assigneeId?: string,
    @Query('reporterId') reporterId?: string,
    @Query('status') status?: WorkItemStatus,
    @Query('priority') priority?: WorkItemPriority,
    @Query('type') type?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'projects')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && projectId) {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    if (allowed !== 'all' && assigneeId && !(allowed as string[]).includes(String(assigneeId))) {
      throw new ForbiddenException('Not allowed');
    }
    if (allowed !== 'all' && reporterId && !(allowed as string[]).includes(String(reporterId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.workItemsService.findAll({
      projectId,
      portfolioId,
      assigneeId,
      reporterId,
      status,
      priority,
      type,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('project/:projectId/kanban')
  async getKanbanBoard(@Param('projectId') projectId: string, @Req() req?: any) {
    if (!canAccessPage(req, 'projects')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.workItemsService.getKanbanBoard(projectId);
  }

  @Get('user/:userId')
  async getUserWorkItems(
    @Param('userId') userId: string,
    @Query('status') status?: WorkItemStatus,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'projects')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String(userId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.workItemsService.getUserWorkItems(userId, status);
  }

  @Get('overdue')
  async getOverdueWorkItems(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'projects')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && projectId) {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.workItemsService.getOverdueWorkItems(
      projectId,
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('stats')
  async getWorkItemStats(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'projects')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.workItemsService.getWorkItemStats(
      projectId,
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req?: any) {
    if (!canAccessPage(req, 'projects')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const wi = await this.workItemsService.findOne(id);
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String((wi as any).projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return wi;
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateWorkItemDto: Prisma.WorkItemUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.workItemsService.update(id, updateWorkItemDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'projects')) throw new ForbiddenException('Not allowed');
    return this.workItemsService.remove(id);
  }
}
