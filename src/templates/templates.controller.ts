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
import { TemplatesService } from './templates.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';

@Controller('templates')
@UseGuards(JwtAuthGuard)
export class TemplatesController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  create(@Body() createTemplateDto: Prisma.ProjectTemplateCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'templates')) throw new ForbiddenException('Not allowed');
    return this.templatesService.create(createTemplateDto);
  }

  @Get()
  async findAll(
    @Query('category') category?: string,
    @Query('isActive') isActive?: string,
    @Query('createdBy') createdBy?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'templates')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.templatesService.findAll({
      category,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
      createdBy,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('most-used')
  async getMostUsedTemplates(@Query('limit') limit?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'templates')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.templatesService.getMostUsedTemplates(
      limit ? parseInt(limit) : 10,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('stats')
  async getTemplateStats(@Query('category') category?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'templates')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.templatesService.getTemplateStats(
      category,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'templates')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const tpl = await this.templatesService.findOne(id);
    const createdBy = (tpl as any).createdBy ? String((tpl as any).createdBy) : null;
    if (allowed !== 'all' && createdBy && !(allowed as string[]).includes(createdBy)) {
      throw new ForbiddenException('Not allowed');
    }
    return tpl;
  }

  @Post(':id/create-project')
  createProjectFromTemplate(
    @Param('id') id: string,
    @Body()
    projectData: {
      name: string;
      portfolioId: string;
      targetStartDate?: string;
      targetEndDate?: string;
    },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'templates')) throw new ForbiddenException('Not allowed');
    return this.templatesService.createProjectFromTemplate(id, {
      ...projectData,
      targetStartDate: projectData.targetStartDate
        ? new Date(projectData.targetStartDate)
        : undefined,
      targetEndDate: projectData.targetEndDate
        ? new Date(projectData.targetEndDate)
        : undefined,
    });
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateTemplateDto: Prisma.ProjectTemplateUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'templates')) throw new ForbiddenException('Not allowed');
    return this.templatesService.update(id, updateTemplateDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'templates')) throw new ForbiddenException('Not allowed');
    return this.templatesService.remove(id);
  }
}
