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
import { IssuesService } from './issues.service';
import { Prisma, IssueStatus, IssuePriority } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { canEditPage } from '../auth/rbac';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('issues')
@UseGuards(JwtAuthGuard)
export class IssuesController {
  constructor(
    private readonly issuesService: IssuesService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Post()
  async create(@Body() createIssueDto: Prisma.IssueCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');

    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const projectId = String((createIssueDto as any)?.Project?.connect?.id || (createIssueDto as any)?.projectId || '');
    if (!projectId) throw new ForbiddenException('projectId is required');
    const can = await this.ppmProjectsService.canUserAccessProject(me.id, projectId);
    if (!can) throw new ForbiddenException('Not allowed');

    const data: any = {
      ...createIssueDto,
      Creator: { connect: { id: me.id } },
      Owner: { connect: { id: me.id } },
      Project: { connect: { id: projectId } },
    };
    delete data.creatorId;
    delete data.ownerId;
    delete data.projectId;
    return this.issuesService.create(data);
  }

  @Get()
  async findAll(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('status') status?: IssueStatus,
    @Query('priority') priority?: IssuePriority,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.issuesService.findAll({
      projectId,
      portfolioId,
      status,
      priority,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    } as any);
  }

  @Get('stats')
  getIssueStats(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.issuesService.getIssueStats(projectId, portfolioId, allowed === 'all' ? undefined : (allowed as string[]));
    });
  }

  @Get('overdue')
  getOverdueIssues(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.issuesService.getOverdueIssues(projectId, portfolioId, allowed === 'all' ? undefined : (allowed as string[]));
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const r = await this.issuesService.findOne(id);
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (String((r as any).creatorId) !== String(me.id) && String((r as any).ownerId) !== String(me.id)) {
      throw new ForbiddenException('Not allowed');
    }
    return r;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateIssueDto: Prisma.IssueUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.issuesService.findOne(id);
    if (String((existing as any).creatorId) !== String(me.id) && String((existing as any).ownerId) !== String(me.id)) {
      throw new ForbiddenException('Not allowed');
    }
    const data: any = { ...updateIssueDto };
    delete data.Creator;
    delete data.Owner;
    delete data.creatorId;
    delete data.ownerId;
    return this.issuesService.update(id, data);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.issuesService.findOne(id);
    if (String((existing as any).creatorId) !== String(me.id) && String((existing as any).ownerId) !== String(me.id)) {
      throw new ForbiddenException('Not allowed');
    }
    return this.issuesService.remove(id);
  }
}
