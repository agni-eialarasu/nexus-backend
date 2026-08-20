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
import { RisksService } from './risks.service';
import { Prisma, RiskStatus, RiskProbability, RiskImpact } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { canEditPage } from '../auth/rbac';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('risks')
@UseGuards(JwtAuthGuard)
export class RisksController {
  constructor(
    private readonly risksService: RisksService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Post()
  async create(@Body() createRiskDto: Prisma.RiskCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');

    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const projectId = String((createRiskDto as any)?.Project?.connect?.id || (createRiskDto as any)?.projectId || '');
    if (!projectId) throw new ForbiddenException('projectId is required');
    const can = await this.ppmProjectsService.canUserAccessProject(me.id, projectId);
    if (!can) throw new ForbiddenException('Not allowed');

    const data: any = {
      ...createRiskDto,
      Creator: { connect: { id: me.id } },
      Owner: { connect: { id: me.id } },
      Project: { connect: { id: projectId } },
    };
    delete data.creatorId;
    delete data.ownerId;
    delete data.projectId;
    return this.risksService.create(data);
  }

  @Get()
  async findAll(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('status') status?: RiskStatus,
    @Query('probability') probability?: RiskProbability,
    @Query('impact') impact?: RiskImpact,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.risksService.findAll({
      projectId,
      portfolioId,
      status,
      probability,
      impact,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    } as any);
  }

  @Get('matrix')
  getRiskMatrix(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.risksService.getRiskMatrix(projectId, portfolioId, allowed === 'all' ? undefined : (allowed as string[]));
    });
  }

  @Get('top')
  getTopRisks(
    @Query('limit') limit?: string,
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.risksService.getTopRisks(
        limit ? parseInt(limit) : 10,
        projectId,
        portfolioId,
        allowed === 'all' ? undefined : (allowed as string[]),
      );
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const r = await this.risksService.findOne(id);
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (String((r as any).creatorId) !== String(me.id) && String((r as any).ownerId) !== String(me.id)) {
      throw new ForbiddenException('Not allowed');
    }
    return r;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateRiskDto: Prisma.RiskUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.risksService.findOne(id);
    if (String((existing as any).creatorId) !== String(me.id) && String((existing as any).ownerId) !== String(me.id)) {
      throw new ForbiddenException('Not allowed');
    }
    const data: any = { ...updateRiskDto };
    delete data.Creator;
    delete data.Owner;
    delete data.creatorId;
    delete data.ownerId;
    return this.risksService.update(id, data);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.risksService.findOne(id);
    if (String((existing as any).creatorId) !== String(me.id) && String((existing as any).ownerId) !== String(me.id)) {
      throw new ForbiddenException('Not allowed');
    }
    return this.risksService.remove(id);
  }
}
