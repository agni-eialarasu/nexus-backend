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
import { TimesheetsService } from './timesheets.service';
import { Prisma, TimesheetStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { canAccessPage, canEditPage } from '../auth/rbac';

@Controller('timesheets')
@UseGuards(JwtAuthGuard)
export class TimesheetsController {
  constructor(
    private readonly timesheetsService: TimesheetsService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  async create(@Body() createTimesheetDto: Prisma.TimesheetEntryCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'timesheets')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const data: any = { ...createTimesheetDto, User: { connect: { id: me.id } } };
    delete data.userId;
    return this.timesheetsService.create(data);
  }

  @Get()
  async findAll(
    @Query('userId') userId?: string,
    @Query('projectId') projectId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('status') status?: TimesheetStatus,
    @Query('approvalStatus') approvalStatus?: string,
    @Query('billable') billable?: string,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed === 'all') {
      return this.timesheetsService.findAll({
        userId,
        projectId,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        status: status || (approvalStatus as TimesheetStatus | undefined),
        billable: billable !== undefined ? billable === 'true' : undefined,
      });
    }
    const allowedIds = allowed as string[];
    if (userId && !allowedIds.includes(String(userId))) throw new ForbiddenException('Not allowed');
    return this.timesheetsService.findAll({
      userIds: userId ? [String(userId)] : allowedIds,
      projectId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      status: status || (approvalStatus as TimesheetStatus | undefined),
      billable: billable !== undefined ? billable === 'true' : undefined,
    });
  }

  @Get('user/:userId/timesheet')
  async getUserTimesheet(
    @Param('userId') userId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Req() req: any,
  ) {
    if (!canAccessPage(req, 'timesheets')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed !== 'all' && !(allowed as string[]).includes(String(userId))) {
      throw new ForbiddenException('Not allowed');
    }
    return this.timesheetsService.getUserTimesheet(userId, new Date(startDate), new Date(endDate));
  }

  @Get('project/:projectId/summary')
  async getProjectTimesheetSummary(
    @Param('projectId') projectId: string,
    @Req() req: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    if (!canAccessPage(req, 'timesheets')) throw new ForbiddenException('Admin only');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.timesheetsService.getProjectTimesheetSummary(
      projectId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get('pending-approvals')
  getPendingApprovals(@Query('approverId') approverId?: string, @Req() req?: any) {
    if (!canAccessPage(req, 'timesheets')) throw new ForbiddenException('Admin only');
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.timesheetsService.getPendingApprovals(approverId, allowed === 'all' ? undefined : (allowed as string[]));
    });
  }

  @Get('stats')
  getTimesheetStats(
    @Query('projectId') projectId?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Req() req?: any,
  ) {
    if (!canAccessPage(req, 'timesheets')) throw new ForbiddenException('Admin only');
    return this.usersService.ensureByEmail(String(req?.user?.email || '')).then(async (me) => {
      const viewMode = 'global';
      if (!viewMode) throw new ForbiddenException('Not allowed');
      const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
      return this.timesheetsService.getTimesheetStats(
        projectId,
        portfolioId,
        startDate ? new Date(startDate) : undefined,
        endDate ? new Date(endDate) : undefined,
        allowed === 'all' ? undefined : (allowed as string[]),
      );
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const entry = await this.timesheetsService.findOne(id);
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    if (String((entry as any).userId) !== String(me.id)) throw new ForbiddenException('Not allowed');
    return entry;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateTimesheetDto: Prisma.TimesheetEntryUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'timesheets')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.timesheetsService.findOne(id);
    if (String((existing as any).userId) !== String(me.id)) throw new ForbiddenException('Not allowed');
    const data: any = { ...updateTimesheetDto };
    delete data.userId;
    delete data.User;
    return this.timesheetsService.update(id, data);
  }

  @Put('submit-for-approval')
  submitForApproval(
    @Body() body: { userId: string; startDate: string; endDate: string },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'timesheets')) {
      // non-editor can only submit their own entries
      return this.usersService.ensureByEmail(String(req?.user?.email || '')).then((me) =>
        this.timesheetsService.submitForApproval(me.id, new Date(body.startDate), new Date(body.endDate)),
      );
    }
    return this.timesheetsService.submitForApproval(
      body.userId,
      new Date(body.startDate),
      new Date(body.endDate),
    );
  }

  @Put('approve')
  approveTimesheets(@Body() body: { entryIds: string[]; approverId: string }, @Req() req: any) {
    if (!canEditPage(req, 'timesheets')) throw new ForbiddenException('Not allowed');
    return this.timesheetsService.approveTimesheets(body.entryIds, body.approverId);
  }

  @Put('reject')
  rejectTimesheets(@Body() body: { entryIds: string[]; approverId: string }, @Req() req: any) {
    if (!canEditPage(req, 'timesheets')) throw new ForbiddenException('Not allowed');
    return this.timesheetsService.rejectTimesheets(body.entryIds, body.approverId);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'timesheets')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const existing = await this.timesheetsService.findOne(id);
    if (String((existing as any).userId) !== String(me.id)) throw new ForbiddenException('Not allowed');
    return this.timesheetsService.remove(id);
  }
}
