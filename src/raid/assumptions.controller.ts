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
import { AssumptionsService } from './assumptions.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { canEditPage } from '../auth/rbac';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('assumptions')
@UseGuards(JwtAuthGuard)
export class AssumptionsController {
  constructor(
    private readonly assumptionsService: AssumptionsService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Post()
  async create(@Body() createAssumptionDto: Prisma.AssumptionCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');

    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const projectId = String((createAssumptionDto as any)?.Project?.connect?.id || (createAssumptionDto as any)?.projectId || '');
    if (!projectId) throw new ForbiddenException('projectId is required');
    const can = await this.ppmProjectsService.canUserAccessProject(me.id, projectId);
    if (!can) throw new ForbiddenException('Not allowed');

    const data: any = {
      ...createAssumptionDto,
      Creator: { connect: { id: me.id } },
      Project: { connect: { id: projectId } },
    };
    delete data.creatorId;
    delete data.projectId;
    return this.assumptionsService.create(data);
  }

  @Get()
  async findAll(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('validated') validated?: string,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.assumptionsService.findAll({
      projectId,
      portfolioId,
      validated: validated !== undefined ? validated === 'true' : undefined,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    } as any);
  }

  @Get('stats')
  getAssumptionStats(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.assumptionsService.getAssumptionStats(
        projectId,
        portfolioId,
        undefined,
        allowed === 'all' ? undefined : (allowed as string[]),
      );
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const a = await this.assumptionsService.findOne(id);
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((a as any).creatorId))) {
      throw new ForbiddenException('Not allowed');
    }
    return a;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateAssumptionDto: Prisma.AssumptionUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.assumptionsService.findOne(id);
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((existing as any).creatorId))) {
      throw new ForbiddenException('Not allowed');
    }
    const data: any = { ...updateAssumptionDto };
    delete data.Creator;
    delete data.creatorId;
    return this.assumptionsService.update(id, data);
  }

  @Put(':id/validate')
  validateAssumption(
    @Param('id') id: string,
    @Body() body: { validated: boolean; validationNotes?: string },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const existing = await this.assumptionsService.findOne(id);
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      if (allowed !== 'all' && !(allowed as string[]).includes(String((existing as any).creatorId))) {
        throw new ForbiddenException('Not allowed');
      }
      return this.assumptionsService.validateAssumption(id, body.validated, body.validationNotes);
    });
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'raid')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.assumptionsService.findOne(id);
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((existing as any).creatorId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.assumptionsService.remove(id);
  }
}
