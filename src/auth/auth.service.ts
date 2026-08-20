import { Injectable, ConflictException, UnauthorizedException, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { DEFAULT_PAGES, allPagesGlobal } from '../users/permissions.constants';

export interface JwtPayload {
  sub: string;
  email: string;
}

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client;
  private jwtSecret: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    this.googleClient = new OAuth2Client(clientId);
    this.jwtSecret = process.env.JWT_SECRET || 'nexus-dev-jwt-secret';
  }

  signToken(payload: JwtPayload): string {
    return jwt.sign(payload, this.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '24h',
    } as jwt.SignOptions);
  }

  verifyToken(token: string): JwtPayload {
    try {
      return jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] }) as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  async register(dto: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    tenantCode?: string;
    tenantName?: string;
  }) {
    const email = dto.email.toLowerCase().trim();

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    let tenantId: string | null = null;
    let isOrgAdmin = false;

    // Join existing tenant by code
    if (dto.tenantCode) {
      const tenant = await this.prisma.tenant.findFirst({ where: { code: dto.tenantCode } });
      if (!tenant) {
        throw new NotFoundException(`Organization with code "${dto.tenantCode}" not found`);
      }
      tenantId = tenant.id;
    }

    // Create new tenant
    if (dto.tenantName && !tenantId) {
      const slug = dto.tenantName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'org';
      const code = this.generateTenantCode(slug);

      // Check slug uniqueness, append random if needed
      let finalSlug = slug;
      const existingSlug = await this.prisma.tenant.findUnique({ where: { slug } });
      if (existingSlug) {
        finalSlug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
      }

      const tenant = await this.prisma.tenant.create({
        data: { slug: finalSlug, name: dto.tenantName, code },
      });
      tenantId = tenant.id;
      isOrgAdmin = true;
    }

    if (!tenantId) {
      throw new BadRequestException('Either a tenant code or organization name is required');
    }

    // Check if this email already exists in this specific tenant
    const existingInTenant = await this.prisma.user.findFirst({
      where: { tenantId, email },
    });
    if (existingInTenant) {
      // Already a member — just sign them in
      const token = this.signToken({ sub: existingInTenant.id, email: existingInTenant.email });
      const { password: _, ...userWithoutPassword } = existingInTenant;
      return { accessToken: token, user: userWithoutPassword };
    }

    const displayName = [dto.firstName, dto.lastName].filter(Boolean).join(' ') || email.split('@')[0];
    let username = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '');

    // Ensure username is unique within this tenant
    const existingUsername = await this.prisma.user.findFirst({
      where: { tenantId, username },
    });
    if (existingUsername) {
      username = `${username}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const user = await this.prisma.user.create({
      data: {
        id: `${username}-${Date.now()}`,
        email,
        password: hashedPassword,
        username,
        displayName,
        firstName: dto.firstName || null,
        lastName: dto.lastName || null,
        cognitoGroups: [],
        tenantId,
        isOrgAdmin,
        permissions: { pages: isOrgAdmin ? allPagesGlobal() : DEFAULT_PAGES },
      },
    });

    // Seed default tenant roles if this is a new org
    if (isOrgAdmin) {
      await this.seedDefaultRoles(tenantId);
    }

    const token = this.signToken({ sub: user.id, email: user.email });
    const { password: _, ...userWithoutPassword } = user;
    return { accessToken: token, user: userWithoutPassword };
  }

  async login(email: string, password: string) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({ where: { email: normalizedEmail } });

    if (!user || !user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const token = this.signToken({ sub: user.id, email: user.email });
    const { password: _, ...userWithoutPassword } = user;
    return { accessToken: token, user: userWithoutPassword };
  }

  async googleLogin(credential: string, tenantCode?: string) {
    const ticket = await this.googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      throw new UnauthorizedException('Invalid Google token');
    }

    const { email, given_name, family_name, sub: googleId } = payload;
    const normalizedEmail = email!.toLowerCase().trim();

    // Check if user exists by googleId first
    let user = await this.prisma.user.findFirst({ where: { googleId } });
    let isNewUser = false;

    if (!user) {
      // Check by email — link if existing password user
      const emailUser = await this.prisma.user.findFirst({ where: { email: normalizedEmail } });
      if (emailUser && emailUser.password) {
        // Link Google account to existing user
        user = await this.prisma.user.update({
          where: { id: emailUser.id },
          data: { googleId },
        });
      } else if (emailUser) {
        user = emailUser;
      }
    }

    if (!user) {
      // New user — need a tenant
      isNewUser = true;

      let tenantId: string | null = null;
      if (tenantCode) {
        const tenant = await this.prisma.tenant.findFirst({ where: { code: tenantCode } });
        if (tenant) tenantId = tenant.id;
      }

      // Return early if new Google user with no tenant — frontend will prompt
      if (!tenantId) {
        return { accessToken: null, user: null, isNewUser: true, needsTenant: true, googleEmail: normalizedEmail, googleId };
      }

      const username = normalizedEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '');
      const displayName = [given_name, family_name].filter(Boolean).join(' ') || username;

      user = await this.prisma.user.create({
        data: {
          id: `${username}-${Date.now()}`,
          email: normalizedEmail,
          googleId,
          username,
          displayName,
          firstName: given_name || null,
          lastName: family_name || null,
          cognitoGroups: [],
          tenantId,
          permissions: { pages: DEFAULT_PAGES },
        },
      });
    }

    const token = this.signToken({ sub: user.id, email: user.email });
    const { password: _, ...userWithoutPassword } = user;
    return { accessToken: token, user: userWithoutPassword, isNewUser };
  }

  async exchangeSupabaseToken(supabaseAccessToken: string, tenantId?: string) {
    const { verifySupabaseJwt } = await import('./supabase-jwt');
    const payload = await verifySupabaseJwt(supabaseAccessToken);
    const email = (payload.email || '').toLowerCase().trim();
    if (!email) {
      throw new UnauthorizedException('No email in Supabase token');
    }

    // Find ALL user records for this email (one per tenant)
    const users = await this.prisma.user.findMany({
      where: { email },
      include: { tenant: { select: { id: true, name: true, slug: true } } },
    });

    // Flow 1: No tenant memberships — prompt create or join
    if (users.length === 0) {
      return {
        accessToken: null,
        user: null,
        isNewUser: true,
        needsTenant: true,
        googleEmail: email,
        googleId: payload.sub || '',
        tenants: [],
      };
    }

    // If tenantId specified, pick that user record
    let user = tenantId
      ? users.find(u => u.tenantId === tenantId)
      : null;

    // Flow 2: Exactly one tenant — auto login
    if (users.length === 1) {
      user = users[0];
    }

    // Flow 3: Multiple tenants — return list for picker (unless tenantId was specified)
    if (users.length > 1 && !user) {
      return {
        accessToken: null,
        user: null,
        needsTenantPicker: true,
        googleEmail: email,
        tenants: users.map(u => ({
          id: u.tenant.id,
          name: u.tenant.name,
          slug: u.tenant.slug,
          userId: u.id,
        })),
      };
    }

    if (!user) {
      throw new UnauthorizedException('User not found for specified tenant');
    }

    // Link googleId if not set
    if (!user.googleId && payload.sub) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { googleId: payload.sub },
      });
    }

    const token = this.signToken({ sub: user.id, email: user.email });
    const { password: _, tenant: __, ...userWithoutPassword } = user as any;
    return { accessToken: token, user: userWithoutPassword };
  }

  async getFullUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenantRole: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  async lookupTenantByCode(code: string) {
    const tenant = await this.prisma.tenant.findFirst({ where: { code } });
    if (!tenant) return null;
    return { id: tenant.id, name: tenant.name, slug: tenant.slug };
  }

  private generateTenantCode(slug: string): string {
    const prefix = slug.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'ORG';
    const year = new Date().getFullYear();
    const random = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `${prefix}-${year}-${random}`;
  }

  private async seedDefaultRoles(tenantId: string) {
    const { DEFAULT_ROLE_PERMISSIONS } = await import('../users/permissions.constants');
    for (const [roleName, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      await this.prisma.tenantRole.upsert({
        where: { tenantId_name: { tenantId, name: roleName } },
        update: { permissions: perms as any, isDefault: true },
        create: { tenantId, name: roleName, permissions: perms as any, isDefault: true },
      });
    }
  }
}
