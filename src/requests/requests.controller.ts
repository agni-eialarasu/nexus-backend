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
import { RequestsService } from './requests.service';
import { Prisma, RequestStatus, RequestPriority } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { isAdminRequest, canAccessPage, canEditPage } from '../auth/rbac';

@Controller('requests')
@UseGuards(JwtAuthGuard)
export class RequestsController {
  constructor(
    private readonly requestsService: RequestsService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  async create(@Body() createRequestDto: Prisma.RequestCreateInput, @Req() req: any) {
    if (!canEditPage(req, 'requests')) throw new ForbiddenException('Not allowed');
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const data: any = {
      ...createRequestDto,
      Owner: { connect: { id: me.id } },
      Creator: { connect: { id: me.id } },
    };
    delete data.ownerId;
    delete data.creatorId;
    return this.requestsService.create(data);
  }

  @Get()
  async findAll(
    @Query('status') status?: RequestStatus,
    @Query('priority') priority?: RequestPriority,
    @Query('ownerId') ownerId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('department') department?: string,
    @Query('projectId') projectId?: string,
    @Query('requestType') requestType?: string,
    @Query('minScore') minScore?: string,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    if (allowed === 'all') {
      return this.requestsService.findAll({
        status,
        priority,
        ownerId,
        creatorId,
        department,
        projectId,
        requestType,
        minScore: minScore ? parseFloat(minScore) : undefined,
      });
    }
    const allowedIds = allowed as string[];
    if (ownerId && !allowedIds.includes(String(ownerId))) throw new ForbiddenException('Not allowed');
    if (creatorId && !allowedIds.includes(String(creatorId))) throw new ForbiddenException('Not allowed');
    return this.requestsService.findAll({
      status,
      priority,
      ownerId,
      creatorId,
      userIds: !ownerId && !creatorId ? allowedIds : undefined,
      department,
      projectId,
      requestType,
      minScore: minScore ? parseFloat(minScore) : undefined,
    });
  }

  @Get('stats')
  async getRequestStats(@Query('portfolioId') portfolioId?: string, @Req() req?: any) {
    // Note: schema doesn't have portfolioId on Request currently; keep param for backwards compatibility
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.requestsService.getRequestStats(allowed === 'all' ? undefined : (allowed as string[]));
  }

  @Get('pending')
  async getPendingRequests(
    @Query('limit') limit?: string,
    @Req() req?: any,
  ) {
    const me = await this.usersService.ensureByEmail(String(req?.user?.email || ''));
    const viewMode = 'global';
    if (!viewMode) throw new ForbiddenException('Not allowed');
    const allowed = await this.usersService.getUserIdsForViewMode(me.id, viewMode, String((me as any).tenantId || ''));
    return this.requestsService.getPendingRequests(
      limit ? parseInt(limit) : 20,
      allowed === 'all' ? undefined : (allowed as string[]),
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const r = await this.requestsService.findOne(id);
    return r;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateRequestDto: Prisma.RequestUpdateInput, @Req() req: any) {
    if (!canEditPage(req, 'requests')) throw new ForbiddenException('Not allowed');
    return this.requestsService.update(id, updateRequestDto);
  }

  @Put(':id/status')
  updateStatus(@Param('id') id: string, @Body() body: { status: RequestStatus }) {
    return this.requestsService.updateStatus(id, body.status);
  }

  @Put(':id/approve')
  approveRequest(
    @Param('id') id: string,
    @Body() body: { convertToProject?: boolean },
    @Req() req: any,
  ) {
    if (!canEditPage(req, 'requests')) throw new ForbiddenException('Not allowed');
    return this.requestsService.approveRequest(id, body.convertToProject);
  }

  @Put(':id/reject')
  rejectRequest(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
    if (!canEditPage(req, 'requests')) throw new ForbiddenException('Not allowed');
    return this.requestsService.rejectRequest(id, body.reason);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    if (!canEditPage(req, 'requests')) throw new ForbiddenException('Not allowed');
    return this.requestsService.remove(id);
  }
}
