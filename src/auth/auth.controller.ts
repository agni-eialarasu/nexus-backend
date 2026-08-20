import { Controller, Post, Get, Body, UseGuards, Request, Query, NotFoundException, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('register')
  async register(@Body() body: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    tenantCode?: string;
    tenantName?: string;
  }) {
    return this.authService.register(body);
  }

  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    return this.authService.login(body.email, body.password);
  }

  @Post('google')
  async googleLogin(@Body() body: { credential: string; tenantCode?: string }) {
    return this.authService.googleLogin(body.credential, body.tenantCode);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Request() req: any) {
    return { success: true, user: await this.authService.getFullUser(req.user.sub) };
  }

  @Get('tenant')
  @UseGuards(JwtAuthGuard)
  async getMyTenant(@Request() req: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.sub },
      select: { tenantId: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const tenant = await this.prisma.tenant.findUnique({ where: { id: user.tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');

    return {
      success: true,
      slug: tenant.slug,
      name: tenant.name,
      code: tenant.code,
    };
  }

  @Post('supabase-exchange')
  async supabaseExchange(@Body() body: { accessToken: string; tenantId?: string }) {
    if (!body.accessToken) throw new BadRequestException('accessToken is required');
    return this.authService.exchangeSupabaseToken(body.accessToken, body.tenantId);
  }

  @Post('setup-tenant')
  @UseGuards(JwtAuthGuard)
  async setupTenant(@Request() req: any, @Body() body: { name: string; companySize?: string }) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.sub },
      select: { tenantId: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const name = (body.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Name must be at least 2 characters');

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'org';
    let finalSlug = slug;
    const existingSlug = await this.prisma.tenant.findUnique({ where: { slug } });
    if (existingSlug && existingSlug.id !== user.tenantId) {
      finalSlug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const tenant = await this.prisma.tenant.update({
      where: { id: user.tenantId },
      data: { name, slug: finalSlug },
    });

    return { success: true, tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug } };
  }

  @Get('my-tenants')
  @UseGuards(JwtAuthGuard)
  async getMyTenants(@Request() req: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.sub },
      select: { email: true, tenantId: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const email = (user.email || '').toLowerCase().trim();

    // Bypass tenant-scoping middleware with a raw query — we need cross-tenant results
    const allUsers: Array<{ id: string; tenantId: string; tenant_id: string; tenant_name: string; tenant_slug: string }> =
      await this.prisma.$queryRaw`
        SELECT u.id, u."tenantId", t.id as tenant_id, t.name as tenant_name, t.slug as tenant_slug
        FROM "User" u
        JOIN "Tenant" t ON t.id = u."tenantId"
        WHERE LOWER(u.email) = ${email}
      `;

    return {
      success: true,
      currentTenantId: user.tenantId,
      tenants: allUsers.map(u => ({ id: u.tenant_id, name: u.tenant_name, slug: u.tenant_slug, userId: u.id })),
    };
  }

  @Post('switch-tenant')
  @UseGuards(JwtAuthGuard)
  async switchTenant(@Request() req: any, @Body() body: { tenantId: string }) {
    if (!body.tenantId) throw new BadRequestException('tenantId is required');

    const currentUser = await this.prisma.user.findUnique({
      where: { id: req.user.sub },
      select: { email: true },
    });
    if (!currentUser) throw new NotFoundException('User not found');

    const email = (currentUser.email || '').toLowerCase().trim();

    // Bypass tenant-scoping middleware — target user is in a different tenant
    const targetUsers: Array<any> = await this.prisma.$queryRaw`
      SELECT * FROM "User" WHERE LOWER(email) = ${email} AND "tenantId" = ${body.tenantId} LIMIT 1
    `;
    if (!targetUsers.length) throw new NotFoundException('You are not a member of that organization');

    const targetUser = targetUsers[0];
    const token = this.authService.signToken({ sub: targetUser.id, email: targetUser.email });
    const { password: _, ...userWithoutPassword } = targetUser;
    return { success: true, accessToken: token, user: userWithoutPassword };
  }

  @Get('tenant/lookup')
  async lookupTenant(@Query('code') code: string) {
    if (!code) return { success: false, error: 'Code is required' };
    const tenant = await this.authService.lookupTenantByCode(code.trim());
    if (!tenant) return { success: false, error: 'Not found' };
    return { success: true, id: tenant.id, name: tenant.name };
  }
}
