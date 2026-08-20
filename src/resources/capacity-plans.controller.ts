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
import { CapacityPlansService } from './capacity-plans.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('capacity-plans')
@UseGuards(JwtAuthGuard)
export class CapacityPlansController {
  constructor(
    private readonly capacityPlansService: CapacityPlansService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createCapacityPlanDto: Prisma.CapacityPlanCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'capacity')) throw new ForbiddenException('Not allowed');
    return this.capacityPlansService.create(createCapacityPlanDto);
  }

  @Get()
  async findAll(
    @Query('userId') userId?: string,
    @Query('period') period?: string,
    @Query('department') department?: string,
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
    return this.capacityPlansService.findAll({
      userId,
      period,
      department,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('overview/:period')
  async getCapacityOverview(@Param('period') period: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.capacityPlansService.getCapacityOverview(
      period,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('user/:userId/history')
  async getUserCapacityHistory(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String(userId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.capacityPlansService.getUserCapacityHistory(
      userId,
      limit ? parseInt(limit) : 12,
    );
  }

  @Get('team/:period')
  async getTeamCapacity(@Param('period') period: string, @Query('role') role?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.capacityPlansService.getTeamCapacity(
      period,
      role,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('available/:period')
  async getAvailableResources(
    @Param('period') period: string,
    @Query('minAvailableHours') minAvailableHours?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.capacityPlansService.getAvailableResources(
      period,
      minAvailableHours ? parseFloat(minAvailableHours) : 40,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req?: any) {
    if (!canAccessPage(req, 'capacity')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const plan = await this.capacityPlansService.findOne(id);
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String((plan as any).userId))) {
      throw new ForbiddenException('Not allowed');
    }
    return plan;
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() updateCapacityPlanDto: Prisma.CapacityPlanUpdateInput,
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'capacity')) throw new ForbiddenException('Not allowed');
    return this.capacityPlansService.update(id, updateCapacityPlanDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'capacity')) throw new ForbiddenException('Not allowed');
    return this.capacityPlansService.remove(id);
  }
}
