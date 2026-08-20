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
import { DashboardsService } from './dashboards.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('dashboards')
@UseGuards(JwtAuthGuard)
export class DashboardsController {
  constructor(
    private readonly dashboardsService: DashboardsService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createDashboardDto: Prisma.DashboardCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'dashboard')) throw new ForbiddenException('Not allowed');
    return this.dashboardsService.create(createDashboardDto);
  }

  @Get()
  findAll(
    @Query('type') type?: string,
    @Query('ownerId') ownerId?: string,
    @Query('isPublic') isPublic?: string,
  ) {
    return this.dashboardsService.findAll({
      type,
      ownerId,
      isPublic: isPublic === 'true',
    });
  }

  @Get('executive')
  async getExecutiveDashboard(@Req() req: any) {
    if (!canAccessPage(req, 'overview')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.dashboardsService.getExecutiveDashboard(
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.dashboardsService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateDashboardDto: Prisma.DashboardUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'dashboard')) throw new ForbiddenException('Not allowed');
    return this.dashboardsService.update(id, updateDashboardDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'dashboard')) throw new ForbiddenException('Not allowed');
    return this.dashboardsService.remove(id);
  }
}
