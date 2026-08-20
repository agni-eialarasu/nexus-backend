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
import { PortfoliosService } from './portfolios.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { isAdminRequest, canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('portfolios')
@UseGuards(JwtAuthGuard)
export class PortfoliosController {
  constructor(
    private readonly portfoliosService: PortfoliosService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  async create(@Body() createPortfolioDto: any, @Req() req: any) {
    if (!canEditPage(req, 'portfolios')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const desiredBudget = Number((createPortfolioDto as any)?.totalBudget || 0);
    await this.portfoliosService.validateCompanyAllocation(null, desiredBudget);
    const strategicCategoryIds = Array.isArray((createPortfolioDto as any)?.strategicCategoryIds) ? (createPortfolioDto as any).strategicCategoryIds : [];
    const data: any = { ...createPortfolioDto, ownerId: me.id };
    delete data.Owner;
    delete data.strategicCategoryIds;

    const created = await this.portfoliosService.create(data);
    if (strategicCategoryIds?.length) {
      await this.portfoliosService.setStrategicCategories((created as any).id, strategicCategoryIds);
    }
    return this.portfoliosService.findOne((created as any).id);
  }

  @Get()
  async findAll(
    @Query('status') status?: string,
    @Query('ownerId') ownerId?: string,
    @Query('strategicAlignment') strategicAlignment?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'portfolios')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.portfoliosService.findAll({
      status,
      ownerId,
      strategicAlignment,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('strategic-alignment')
  async getStrategicAlignment(@Req() req: any) {
    if (!canAccessPage(req, 'portfolios')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.portfoliosService.getStrategicAlignment(allowed === 'all' ? undefined : (allowed as string[]));
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'portfolios')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.portfoliosService.canAnyUserAccessPortfolio(allowed as string[], id);
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.portfoliosService.findOne(id);
  }

  @Get(':id/metrics')
  async getMetrics(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'portfolios')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.portfoliosService.canAnyUserAccessPortfolio(allowed as string[], id);
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.portfoliosService.getPortfolioMetrics(id);
  }

  @Get(':id/members')
  async listMembers(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'portfolios')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.portfoliosService.canAnyUserAccessPortfolio(allowed as string[], id);
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.portfoliosService.listMembers(id);
  }

  @Post(':id/members')
  addMember(@Param('id') id: string, @Body() body: { userId: string; role?: string | null }, @Req() req: any) {
    if (!canEditPage(req, 'portfolios')) throw new ForbiddenException('Not allowed');
    return this.portfoliosService.addMember(id, body);
  }

  @Delete(':id/members/:userId')
  removeMember(@Param('id') id: string, @Param('userId') userId: string, @Req() req: any) {
    if (!canEditPage(req, 'portfolios')) throw new ForbiddenException('Not allowed');
    return this.portfoliosService.removeMember(id, userId);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updatePortfolioDto: any, @Req() req: any) {
    if (!canEditPage(req, 'portfolios')) throw new ForbiddenException('Not allowed');
    const desiredBudget =
      (updatePortfolioDto as any)?.totalBudget && typeof (updatePortfolioDto as any).totalBudget === 'object' && 'set' in (updatePortfolioDto as any).totalBudget
        ? Number(((updatePortfolioDto as any).totalBudget as any).set || 0)
        : Number((updatePortfolioDto as any)?.totalBudget ?? 0);
    if (desiredBudget) {
      await this.portfoliosService.validateCompanyAllocation(String(id), desiredBudget);
    }
    const strategicCategoryIds = Array.isArray((updatePortfolioDto as any)?.strategicCategoryIds) ? (updatePortfolioDto as any).strategicCategoryIds : null;
    const data: any = { ...updatePortfolioDto };
    delete data.strategicCategoryIds;
    const updated = await this.portfoliosService.update(id, data);
    if (strategicCategoryIds) {
      await this.portfoliosService.setStrategicCategories(String(id), strategicCategoryIds);
    }
    return this.portfoliosService.findOne(String((updated as any).id || id));
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'portfolios')) throw new ForbiddenException('Not allowed');
    return this.portfoliosService.remove(id);
  }
}
