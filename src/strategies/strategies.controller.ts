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
import { StrategiesService } from './strategies.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('strategies')
@UseGuards(JwtAuthGuard)
export class StrategiesController {
  constructor(
    private readonly strategiesService: StrategiesService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createStrategyDto: Prisma.StrategyCreateInput) {
    return this.strategiesService.create(createStrategyDto);
  }

  @Get()
  async findAll(
    @Query('q') q?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.strategiesService.findAll({
      q,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('portfolio/:portfolioId')
  async getPortfolioStrategies(@Param('portfolioId') portfolioId: string, @Req() req?: any) {
    // Schema doesn't link strategies directly to portfolios; return all for now
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.strategiesService.getPortfolioStrategies(
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('stats')
  async getStrategyStats(@Query('portfolioId') portfolioId?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.strategiesService.getStrategyStats(
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req?: any) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const rows = await this.strategiesService.findAll({ userIds: allowed === 'all' ? undefined : (allowed as string[]) });
    if (!rows.some((r: any) => String(r.id) === String(id))) throw new ForbiddenException('Not allowed');
    return this.strategiesService.findOne(id);
  }

  @Get(':id/alignment')
  async getStrategyAlignment(@Param('id') id: string, @Req() req?: any) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.strategiesService.getStrategyAlignment(
      id,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateStrategyDto: Prisma.StrategyUpdateInput) {
    return this.strategiesService.update(id, updateStrategyDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.strategiesService.remove(id);
  }
}
