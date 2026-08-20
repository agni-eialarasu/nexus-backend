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
import { StrategicCategoriesService } from './strategic-categories.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canEditPage, canAccessPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('strategic-categories')
@UseGuards(JwtAuthGuard)
export class StrategicCategoriesController {
  constructor(
    private readonly strategicCategoriesService: StrategicCategoriesService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createCategoryDto: Prisma.StrategicCategoryCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'strategic-alignment')) throw new ForbiddenException('Not allowed');
    return this.strategicCategoriesService.create(createCategoryDto);
  }

  @Get()
  async findAll(@Query('portfolioId') portfolioId?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.strategicCategoriesService.findAll(
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('portfolio-summary')
  async portfolioSummary(@Req() req: any) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.strategicCategoriesService.getPortfolioSummary(
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'strategic-alignment')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed === 'all') return this.strategicCategoriesService.findOne(id);
    const rows = await this.strategicCategoriesService.findAll(undefined, allowed as string[]);
    if (!rows.some((r: any) => String(r.id) === String(id))) throw new ForbiddenException('Not allowed');
    return this.strategicCategoriesService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateCategoryDto: Prisma.StrategicCategoryUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'strategic-alignment')) throw new ForbiddenException('Not allowed');
    return this.strategicCategoriesService.update(id, updateCategoryDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'strategic-alignment')) throw new ForbiddenException('Not allowed');
    return this.strategicCategoriesService.remove(id);
  }
}
