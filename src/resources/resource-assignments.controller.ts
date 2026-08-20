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
import { ResourceAssignmentsService } from './resource-assignments.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('resource-assignments')
@UseGuards(JwtAuthGuard)
export class ResourceAssignmentsController {
  constructor(
    private readonly resourceAssignmentsService: ResourceAssignmentsService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Post()
  create(@Body() createAssignmentDto: Prisma.ResourceAssignmentCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'capacity')) throw new ForbiddenException('Not allowed');
    return this.resourceAssignmentsService.create(createAssignmentDto);
  }

  @Get()
  async findAll(
    @Query('userId') userId?: string,
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('role') role?: string,
    @Query('active') active?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && userId && !(allowed as string[]).includes(String(userId))) {
      throw new ForbiddenException('Not allowed');
    }
    if (allowed !== 'all' && projectId) {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.resourceAssignmentsService.findAll({
      userId,
      projectId,
      portfolioId,
      role,
      active: active !== undefined ? active === 'true' : undefined,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('user/:userId')
  async getUserAssignments(@Param('userId') userId: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String(userId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.resourceAssignmentsService.getUserAssignments(userId);
  }

  @Get('project/:projectId/team')
  async getProjectTeam(@Param('projectId') projectId: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.resourceAssignmentsService.getProjectTeam(
      projectId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('overallocated')
  async getOverallocatedResources(@Query('portfolioId') portfolioId?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.resourceAssignmentsService.getOverallocatedResources(
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const assignment = await this.resourceAssignmentsService.findOne(id);
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((assignment as any).userId))) {
      throw new ForbiddenException('Not allowed');
    }
    return assignment;
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateAssignmentDto: Prisma.ResourceAssignmentUpdateInput,
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'capacity')) throw new ForbiddenException('Not allowed');
    return this.resourceAssignmentsService.update(id, updateAssignmentDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'capacity')) throw new ForbiddenException('Not allowed');
    return this.resourceAssignmentsService.remove(id);
  }
}
