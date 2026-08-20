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
import { KanbanCardsService } from './kanban-cards.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('kanban-cards')
@UseGuards(JwtAuthGuard)
export class KanbanCardsController {
  constructor(
    private readonly kanbanCardsService: KanbanCardsService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  private async assertCanAccessProject(req: any, projectId: string) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = (me as any)?.permissions?.pages?.projects;
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed === 'all') return true;
    const can = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], projectId);
    if (!can) throw new ForbiddenException('Not allowed');
    return true;
  }

  @Post()
  async create(@Body() createKanbanCardDto: Prisma.KanbanCardCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'projects')) {
      const boardId = String((createKanbanCardDto as any)?.Board?.connect?.id || (createKanbanCardDto as any)?.boardId || '');
      if (!boardId) throw new ForbiddenException('boardId is required');
      const projectId = await this.kanbanCardsService.getProjectIdForBoard(boardId);
      await this.assertCanAccessProject(req, projectId);
    }
    return this.kanbanCardsService.create(createKanbanCardDto);
  }

  @Get()
  async findAll(@Query('projectId') projectId?: string, @Query('boardId') boardId?: string, @Req() req?: any) {
    const pid = projectId
      ? String(projectId)
      : boardId
        ? await this.kanbanCardsService.getProjectIdForBoard(String(boardId))
        : '';
    if (pid) await this.assertCanAccessProject(req, pid);
    return this.kanbanCardsService.findAll({ projectId, boardId });
  }

  @Get('project/:projectId/board')
  async getBoard(@Param('projectId') projectId: string, @Req() req: any) {
    await this.assertCanAccessProject(req, String(projectId));
    return this.kanbanCardsService.getBoard(projectId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const card = await this.kanbanCardsService.findOne(id);
    const projectId = (card as any)?.Board?.projectId || (card as any)?.Board?.Project?.id || null;
    if (projectId) await this.assertCanAccessProject(req, String(projectId));
    return card;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateKanbanCardDto: Prisma.KanbanCardUpdateInput, @Req() req: any) {
    const existing = await this.kanbanCardsService.findOne(id);
    const projectId = (existing as any)?.Board?.projectId || null;
    if (projectId) await this.assertCanAccessProject(req, String(projectId));
    return this.kanbanCardsService.update(id, updateKanbanCardDto);
  }

  @Put(':id/move')
  moveCard(
    @Param('id') id: string,
    @Body() body: { column?: string; order?: number },
    @Req() req: any,
  ) {
    return this.kanbanCardsService.findOne(id).then(async (existing) => {
      const projectId = (existing as any)?.Board?.projectId || null;
      if (projectId) await this.assertCanAccessProject(req, String(projectId));
      return this.kanbanCardsService.moveCard(id, body.column, body.order ?? 0);
    });
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    const existing = await this.kanbanCardsService.findOne(id);
    const projectId = (existing as any)?.Board?.projectId || null;
    if (projectId) await this.assertCanAccessProject(req, String(projectId));
    return this.kanbanCardsService.remove(id);
  }

  @Put(':id/claim')
  async claim(@Param('id') id: string, @Req() req: any) {
    const existing = await this.kanbanCardsService.findOne(id);
    const projectId = (existing as any)?.Board?.projectId || null;
    if (projectId) await this.assertCanAccessProject(req, String(projectId));

    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    return this.kanbanCardsService.claim(id, me.id, me.id, canEditPage(req, 'projects'));
  }

  @Put(':id/unclaim')
  async unclaim(@Param('id') id: string, @Req() req: any) {
    const existing = await this.kanbanCardsService.findOne(id);
    const projectId = (existing as any)?.Board?.projectId || null;
    if (projectId) await this.assertCanAccessProject(req, String(projectId));

    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    return this.kanbanCardsService.unclaim(id, me.id, me.id, canEditPage(req, 'projects'));
  }
}
