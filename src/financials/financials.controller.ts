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
import { FinancialsService } from './financials.service';
import { Prisma } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { isAdminRequest, canAccessPage, canEditPage } from '../auth/rbac';
import { UsersService } from '../users/users.service';
import { PpmProjectsService } from '../ppm-projects/ppm-projects.service';

@Controller('financials')
@UseGuards(JwtAuthGuard)
export class FinancialsController {
  constructor(
    private readonly financialsService: FinancialsService,
    private readonly usersService: UsersService,
    private readonly ppmProjectsService: PpmProjectsService,
  ) {}

  @Get('company-budget')
  getCompanyBudget(@Req() req: any) {
    if (!canAccessPage(req, 'financials')) throw new ForbiddenException('Admin only');
    return this.financialsService.getCompanyBudget();
  }

  @Put('company-budget')
  upsertCompanyBudget(@Body() body: { totalBudget: number; fiscalYear?: number | null; currency?: string | null }, @Req() req: any) {
    if (!canEditPage(req, 'financials')) throw new ForbiddenException('Not allowed');
    return this.financialsService.upsertCompanyBudget(body);
  }

  @Post()
  create(@Body() createFinancialDto: Prisma.ProjectFinancialCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'financials')) throw new ForbiddenException('Not allowed');
    return this.financialsService.create(createFinancialDto);
  }

  @Get()
  async findAll(
    @Query('projectId') projectId?: string,
    @Query('type') type?: string,
    @Query('fiscalYear') fiscalYear?: string,
    @Query('fiscalQuarter') fiscalQuarter?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'financials')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && projectId) {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.financialsService.findAll({
      projectId,
      type: type as any,
      fiscalYear: fiscalYear ? parseInt(fiscalYear) : undefined,
      fiscalQuarter: fiscalQuarter ? parseInt(fiscalQuarter) : undefined,
      userIds: allowed === 'all' ? undefined : (allowed as string[]),
    });
  }

  @Get('fiscal-summary')
  async getFiscalSummary(
    @Query('fiscalYear') fiscalYear?: string,
    @Query('fiscalQuarter') fiscalQuarter?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'financials')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.financialsService.getFiscalSummary(
      fiscalYear ? parseInt(fiscalYear) : undefined,
      fiscalQuarter ? parseInt(fiscalQuarter) : undefined,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('project/:projectId/budget-health')
  async getProjectBudgetHealth(@Param('projectId') projectId: string, @Req() req: any) {
    if (!canAccessPage(req, 'financials')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all') {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String(projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return this.financialsService.getProjectBudgetHealth(projectId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    if (!canAccessPage(req, 'financials')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    const entry = await this.financialsService.findOne(id);
    if (allowed !== 'all') {
      const ok = await this.ppmProjectsService.canAnyUserAccessProject(allowed as string[], String((entry as any).projectId));
      if (!ok) throw new ForbiddenException('Not allowed');
    }
    return entry;
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateFinancialDto: Prisma.ProjectFinancialUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'financials')) throw new ForbiddenException('Not allowed');
    return this.financialsService.update(id, updateFinancialDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'financials')) throw new ForbiddenException('Not allowed');
    return this.financialsService.remove(id);
  }
}
