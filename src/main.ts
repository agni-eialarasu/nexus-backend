import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { PrismaService } from './prisma/prisma.service';
import { runWithTenantContext } from './tenant/tenant-context';
import * as jwt from 'jsonwebtoken';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const port = process.env.PORT || 3001;
  const jwtSecret = process.env.JWT_SECRET || 'nexus-dev-jwt-secret';

  const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : ['http://localhost:3000', 'http://localhost:80', 'https://nexus.cetana.io'];
  const allowAnyOrigin = allowedOrigins.includes('*');

  app.enableCors({
    origin: allowAnyOrigin
      ? true
      : (origin, callback) => {
          if (!origin) return callback(null, true);
          if (allowedOrigins.includes(origin)) return callback(null, true);
          return callback(new Error('Not allowed by CORS'), false);
        },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const prisma = app.get(PrismaService);
  const RESERVED_PREFIXES = new Set(['api-docs', 'healthcheck', 'health']);
  // Auth endpoints that don't require tenant context
  const PUBLIC_AUTH_PATHS = new Set(['register', 'login', 'google', 'lookup', 'supabase-exchange']);

  app.use(async (req: any, res: any, next: any) => {
    try {
      const originalUrl: string = String(req.url || '/');
      const [pathOnly] = originalUrl.split('?');
      const parts = pathOnly.split('/').filter(Boolean);

      // Skip tenant resolution for non-app routes
      if (parts[0] && RESERVED_PREFIXES.has(parts[0])) return next();

      // Skip tenant resolution for public auth endpoints
      if (parts[0] === 'api' && parts[1] === 'auth') {
        const authEndpoint = parts[2];
        if (!authEndpoint || PUBLIC_AUTH_PATHS.has(authEndpoint)) return next();
        // tenant/lookup is also public
        if (authEndpoint === 'tenant' && parts[3] === 'lookup') return next();
      }

      // Resolve tenant from JWT → user → tenant
      const authHeader = req.headers['authorization'] || '';
      if (authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7);
        try {
          const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as any;
          if (decoded.sub) {
            const user = await prisma.user.findFirst({
              where: { id: decoded.sub },
              select: { tenantId: true },
            });
            if (user) {
              const tenant = await prisma.tenant.findUnique({ where: { id: user.tenantId } });
              if (tenant) {
                return runWithTenantContext({ tenantId: tenant.id, tenantSlug: tenant.slug }, () => next());
              }
            }
          }
        } catch {
          // Token verify failed — fall through
        }
      }

      // No tenant resolved — block non-public routes
      return res.status(403).json({ error: 'Authentication required' });
    } catch (e) {
      res.status(500).json({ error: 'Internal error' });
    }
  });

  // Swagger
  const swaggerPath = process.env.SWAGGER_PATH || 'api-docs';
  const config = new DocumentBuilder()
    .setTitle('Nexus Backend API')
    .setDescription('Swagger UI for Nexus backend endpoints')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(swaggerPath, app, document);

  await app.listen(port);
  console.log(`Nexus Backend running on http://0.0.0.0:${port}`);
}
bootstrap();
