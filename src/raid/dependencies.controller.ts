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
import { DependenciesService } from './dependencies.service';
import { Prisma, DependencyStatus, DependencyType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { canEditPage } from '../auth/rbac';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('dependencies')
@UseGuards(JwtAuthGuard)
export class DependenciesController {
  constructor(
    private readonly dependenciesService: DependenciesService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Post()
  async create(@Body() createDependencyDto: Prisma.DependencyCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');

    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const dependentProjectId = String((createDependencyDto as any)?.DependentProject?.connect?.id || (createDependencyDto as any)?.dependentProjectId || (createDependencyDto as any)?.projectId || '');
    const dependencyProjectId = String((createDependencyDto as any)?.DependencyProject?.connect?.id || (createDependencyDto as any)?.dependencyProjectId || (createDependencyDto as any)?.dependentOnProjectId || '');
    if (!dependentProjectId) throw new ForbiddenException('dependentProjectId (projectId) is required');
    if (!dependencyProjectId) throw new ForbiddenException('dependencyProjectId (dependentOnProjectId) is required');

    const can = await this.ppmProjectsService.canUserAccessProject(me.id, dependentProjectId);
    if (!can) throw new ForbiddenException('Not allowed');

    const data: any = {
      ...createDependencyDto,
      Creator: { connect: { id: me.id } },
      DependentProject: { connect: { id: dependentProjectId } },
      DependencyProject: { connect: { id: dependencyProjectId } },
    };
    delete data.creatorId;
    delete data.dependentProjectId;
    delete data.dependencyProjectId;
    delete data.projectId;
    delete data.dependentOnProjectId;
    return this.dependenciesService.create(data);
  }

  @Get()
  async findAll(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('dependentOnProjectId') dependentOnProjectId?: string,
    @Query('status') status?: DependencyStatus,
    @Query('type') type?: DependencyType,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.dependenciesService.findAll({
      projectId,
      portfolioId,
      dependentOnProjectId,
      status,
      type,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    } as any);
  }

  @Get('project/:projectId/chain')
  getDependencyChain(@Param('projectId') projectId: string, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    return this.dependenciesService.getDependencyChain(projectId);
  }

  @Get('blocked')
  getBlockedDependencies(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    return this.dependenciesService.getBlockedDependencies(projectId, portfolioId);
  }

  @Get('stats')
  getDependencyStats(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.dependenciesService.getDependencyStats(
        projectId,
        portfolioId,
        undefined,
        allowed === 'all' ? undefined : (allowed as string[]),
      );
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const d = await this.dependenciesService.findOne(id);
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((d as any).creatorId))) {
      throw new ForbiddenException('Not allowed');
    }
    return d;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateDependencyDto: Prisma.DependencyUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.dependenciesService.findOne(id);
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((existing as any).creatorId))) {
      throw new ForbiddenException('Not allowed');
    }
    const data: any = { ...updateDependencyDto };
    delete data.Creator;
    delete data.creatorId;
    delete data.DependentProject;
    delete data.DependencyProject;
    delete data.dependentProjectId;
    delete data.dependencyProjectId;
    return this.dependenciesService.update(id, data);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.dependenciesService.findOne(id);
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((existing as any).creatorId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.dependenciesService.remove(id);
  }
}
