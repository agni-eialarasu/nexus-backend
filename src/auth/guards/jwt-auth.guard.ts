import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { getTenantContext } from '../../tenant/tenant-context';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('No authorization header');
    }

    const token = authHeader.slice(7);
    const payload = this.authService.verifyToken(token);

    request.user = payload;

    // Attach DB user if possible
    if (payload.email) {
      try {
        const ctx = getTenantContext();
        request.dbUser = await this.prisma.user.findFirst({
          where: ctx?.tenantId
            ? { tenantId: ctx.tenantId, email: payload.email }
            : { email: payload.email },
          include: { tenantRole: true },
        });
      } catch {
        request.dbUser = null;
      }
    }

    return true;
  }
}
