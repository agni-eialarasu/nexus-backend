import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BeaconService } from './beacon.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { canAccessPage, canEditPage } from '../auth/rbac';

@Controller('beacon')
@UseGuards(JwtAuthGuard)
export class BeaconController {
  constructor(private readonly beacon: BeaconService) {}

  private readGuard(req: any) {
    if (!canAccessPage(req, 'beacon')) throw new ForbiddenException('Not allowed');
  }
  private editGuard(req: any) {
    if (!canEditPage(req, 'beacon')) throw new ForbiddenException('Not allowed');
  }

  @Get()
  getModel(@Req() req: any) {
    this.readGuard(req);
    return this.beacon.getModel();
  }

  // ---- Domains ----
  @Post('domains')
  createDomain(@Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.createDomain(body);
  }
  @Put('domains/:id')
  updateDomain(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.updateDomain(id, body);
  }
  @Delete('domains/:id')
  deleteDomain(@Param('id') id: string, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.deleteDomain(id);
  }

  // ---- Capabilities ----
  @Post('capabilities')
  createCapability(@Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.createCapability(body);
  }
  @Put('capabilities/:id')
  updateCapability(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.updateCapability(id, body);
  }
  @Delete('capabilities/:id')
  deleteCapability(@Param('id') id: string, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.deleteCapability(id);
  }

  // ---- Sub-capabilities ----
  @Post('sub-capabilities')
  createSub(@Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.createSubCapability(body);
  }
  @Put('sub-capabilities/:id')
  updateSub(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.updateSubCapability(id, body);
  }
  @Delete('sub-capabilities/:id')
  deleteSub(@Param('id') id: string, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.deleteSubCapability(id);
  }

  // ---- Applications ----
  @Post('applications')
  createApp(@Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.createApplication(body);
  }
  @Put('applications/:id')
  updateApp(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.updateApplication(id, body);
  }
  @Delete('applications/:id')
  deleteApp(@Param('id') id: string, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.deleteApplication(id);
  }

  // ---- Initiatives ----
  @Post('initiatives')
  createInit(@Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.createInitiative(body);
  }
  @Put('initiatives/:id')
  updateInit(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.updateInitiative(id, body);
  }
  @Delete('initiatives/:id')
  deleteInit(@Param('id') id: string, @Req() req: any) {
    this.editGuard(req);
    return this.beacon.deleteInitiative(id);
  }
}
