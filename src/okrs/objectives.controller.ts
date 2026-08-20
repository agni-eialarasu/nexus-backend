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
import { ObjectivesService } from './objectives.service';
import { Prisma, ObjectiveStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { canEditPage, canAccessPage } from '../auth/rbac';

@Controller('objectives')
@UseGuards(JwtAuthGuard)
export class ObjectivesController {
  constructor(
    private readonly objectivesService: ObjectivesService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  async create(@Body() createObjectiveDto: Prisma.ObjectiveCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'okrs')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const data: any = {
      ...createObjectiveDto,
      Owner: { connect: { id: me.id } },
    };
    delete data.ownerId;
    return this.objectivesService.create(data);
  }

  @Get()
  async findAll(
    @Query('ownerId') ownerId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('projectId') projectId?: string,
    @Query('status') status?: ObjectiveStatus,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'okrs')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && ownerId && !(allowed as string[]).includes(String(ownerId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.objectivesService.findAll({
      ownerId,
      portfolioId,
      projectId,
      status,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('portfolio/:portfolioId/hierarchy')
  async getPortfolioOKRHierarchy(@Param('portfolioId') portfolioId: string, @Req() req?: any) {
    if (!canAccessPage(req, 'okrs')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.objectivesService.getPortfolioOKRHierarchy(
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('stats')
  async getOKRStats(
    @Query('portfolioId') portfolioId?: string,
    @Query('projectId') projectId?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'okrs')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.objectivesService.getOKRStats(
      portfolioId,
      projectId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req?: any) {
    if (!canAccessPage(req, 'okrs')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const obj = await this.objectivesService.findOne(id);
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((obj as any).ownerId))) {
      throw new ForbiddenException('Not allowed');
    }
    return obj;
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateObjectiveDto: Prisma.ObjectiveUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'okrs')) throw new ForbiddenException('Not allowed');
    // Prevent ownership changes via API.
    const data: any = { ...updateObjectiveDto };
    delete data.Owner;
    delete data.ownerId;
    return this.objectivesService.update(id, data);
  }

  @Put(':id/progress')
  updateProgress(@Param('id') id: string) {
    return this.objectivesService.updateProgress(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.objectivesService.remove(id);
  }
}
