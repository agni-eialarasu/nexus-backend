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
import { KeyResultsService } from './key-results.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { ObjectivesService } from './objectives.service';
import { canAccessPage, canEditPage } from '../auth/rbac';

@Controller('key-results')
@UseGuards(JwtAuthGuard)
export class KeyResultsController {
  constructor(
    private readonly keyResultsService: KeyResultsService,
    private readonly usersService: UsersService,
    private readonly objectivesService: ObjectivesService,
  ) {}

  private async assertOkrsAccess(req: any, objectiveId: string) {
    if (!canAccessPage(req, 'okrs')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed === 'all') return true;
    const obj = await this.objectivesService.findOne(String(objectiveId));
    if (!(allowed as string[]).includes(String((obj as any).ownerId))) {
      throw new ForbiddenException('Not allowed');
    }
    return true;
  }

  @Post()
  async create(@Body() createKeyResultDto: Prisma.KeyResultCreateInput, @Req() req: any) {
    const objectiveId = String((createKeyResultDto as any)?.Objective?.connect?.id || (createKeyResultDto as any)?.objectiveId || '');
    if (!objectiveId) throw new ForbiddenException('objectiveId is required');
    await this.assertOkrsAccess(req, objectiveId);
    return this.keyResultsService.create(createKeyResultDto);
  }

  @Get()
  async findAll(
    @Query('objectiveId') objectiveId?: string,
    @Req() req?: any,
  ) {
    if (!objectiveId) throw new ForbiddenException('objectiveId is required');
    await this.assertOkrsAccess(req, objectiveId);
    return this.keyResultsService.findAll({
      objectiveId,
    });
  }

  @Get('stats')
  async getKeyResultStats(@Query('objectiveId') objectiveId?: string, @Req() req?: any) {
    if (objectiveId) await this.assertOkrsAccess(req, objectiveId);
    return this.keyResultsService.getKeyResultStats(objectiveId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const kr = await this.keyResultsService.findOne(id);
    const objectiveId = String((kr as any)?.objectiveId || (kr as any)?.Objective?.id || '');
    if (objectiveId) await this.assertOkrsAccess(req, objectiveId);
    return kr;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateKeyResultDto: Prisma.KeyResultUpdateInput, @Req() req: any) {
    const existing = await this.keyResultsService.findOne(id);
    const objectiveId = String((existing as any)?.objectiveId || (existing as any)?.Objective?.id || '');
    if (objectiveId) await this.assertOkrsAccess(req, objectiveId);
    return this.keyResultsService.update(id, updateKeyResultDto);
  }

  @Put(':id/progress')
  async updateProgress(@Param('id') id: string, @Body() body: { currentValue: number }, @Req() req: any) {
    const existing = await this.keyResultsService.findOne(id);
    const objectiveId = String((existing as any)?.objectiveId || (existing as any)?.Objective?.id || '');
    if (objectiveId) await this.assertOkrsAccess(req, objectiveId);
    return this.keyResultsService.updateProgress(id, body.currentValue);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    const existing = await this.keyResultsService.findOne(id);
    const objectiveId = String((existing as any)?.objectiveId || (existing as any)?.Objective?.id || '');
    if (objectiveId) await this.assertOkrsAccess(req, objectiveId);
    return this.keyResultsService.remove(id);
  }
}
