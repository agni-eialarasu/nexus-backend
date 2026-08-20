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
import { RoadmapsService } from './roadmaps.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { isAdminRequest, canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('roadmaps')
@UseGuards(JwtAuthGuard)
export class RoadmapsController {
  constructor(
    private readonly roadmapsService: RoadmapsService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createRoadmapDto: Prisma.RoadmapCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.create(createRoadmapDto);
  }

  @Get()
  async findAll(
    @Query('portfolioId') portfolioId?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.roadmapsService.findAll({
      portfolioId,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('portfolio/:portfolioId')
  async getPortfolioRoadmap(@Param('portfolioId') portfolioId: string, @Req() req: any) {
    if (!canAccessPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.roadmapsService.getPortfolioRoadmap(
      portfolioId,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('milestones/upcoming')
  getUpcomingMilestones(
    @Query('portfolioId') portfolioId?: string,
    @Query('days') days?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.roadmapsService.getUpcomingMilestones(
        portfolioId,
        days ? parseInt(days) : 30,
        allowed === 'all' ? undefined : (allowed as string[]),
      );
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const roadmaps = await this.roadmapsService.findAll({ userIds: allowed === 'all' ? undefined : (allowed as string[]) });
    if (!roadmaps.some((r: any) => String(r.id) === String(id))) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.findOne(id);
  }

  @Get(':id/timeline')
  async getTimeline(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const roadmaps = await this.roadmapsService.findAll({ userIds: allowed === 'all' ? undefined : (allowed as string[]) });
    if (!roadmaps.some((r: any) => String(r.id) === String(id))) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.getTimeline(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateRoadmapDto: Prisma.RoadmapUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.update(id, updateRoadmapDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.remove(id);
  }

  // ---- Roadmap Items ----

  @Post(':id/items')
  createItem(@Param('id') roadmapId: string, @Body() body: Prisma.RoadmapItemCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.createItem(roadmapId, body);
  }

  @Put('items/:itemId')
  updateItem(@Param('itemId') itemId: string, @Body() body: Prisma.RoadmapItemUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.updateItem(itemId, body);
  }

  @Delete('items/:itemId')
  removeItem(@Param('itemId') itemId: string, @Req() req: any) {
    if (!canEditPage(req, 'roadmaps')) throw new ForbiddenException('Not allowed');
    return this.roadmapsService.removeItem(itemId);
  }
}
