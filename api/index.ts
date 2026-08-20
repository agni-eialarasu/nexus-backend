import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { ExpressAdapter } from '@nestjs/platform-express';
import express from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as jwt from 'jsonwebtoken';
import { runWithTenantContext } from '../src/tenant/tenant-context';

let cachedApp: any;

async function createApp() {
  if (cachedApp) {
    return cachedApp;
  }

  try {
    const expressApp = express();
    const jwtSecret = process.env.JWT_SECRET || 'nexus-dev-jwt-secret';

    const { PrismaClient } = require('@prisma/client');
    const tenantPrisma = new PrismaClient();
    const RESERVED_PREFIXES = new Set(['api-docs', 'healthcheck', 'health']);
    const PUBLIC_AUTH_PATHS = new Set(['register', 'login', 'google', 'lookup', 'supabase-exchange']);

    const allowedOrigins = process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',')
      : ['http://localhost:3000', 'https://www.cetana.io', 'https://cetana.io', 'https://nexus.cetana.io'];

    function setCorsHeaders(req: any, res: any) {
      const origin = req.headers['origin'];
      if (origin && allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,PATCH,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      }
    }

    expressApp.use(async (req: any, res: any, next: any) => {
      try {
        setCorsHeaders(req, res);
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }

        const originalUrl: string = String(req.url || '/');
        const [pathOnly] = originalUrl.split('?');
        const parts = pathOnly.split('/').filter(Boolean);

        if (parts[0] && RESERVED_PREFIXES.has(parts[0])) return next();

        // Skip tenant resolution for public auth endpoints
        if (parts[0] === 'api' && parts[1] === 'auth') {
          const authEndpoint = parts[2];
          if (!authEndpoint || PUBLIC_AUTH_PATHS.has(authEndpoint)) return next();
          if (authEndpoint === 'tenant' && parts[3] === 'lookup') return next();
        }

        // Resolve tenant from JWT → user → tenant
        const authHeader = req.headers['authorization'] || '';
        if (authHeader.startsWith('Bearer ')) {
          const token = authHeader.slice(7);
          try {
            const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as any;
            if (decoded.sub) {
              const user = await tenantPrisma.user.findFirst({
                where: { id: decoded.sub },
                select: { tenantId: true },
              });
              if (user) {
                const tenant = await tenantPrisma.tenant.findUnique({ where: { id: user.tenantId } });
                if (tenant) {
                  return runWithTenantContext({ tenantId: tenant.id, tenantSlug: tenant.slug }, () => next());
                }
              }
            }
          } catch {
            // Token verify failed
          }
        }

        res.status(403).json({ error: 'Authentication required' });
        return;
      } catch (e: any) {
        console.error('Tenant resolution error:', e);
        res.status(500).json({ error: 'Internal error' });
      }
    });

    const app = await NestFactory.create(AppModule, new ExpressAdapter(expressApp));

    app.enableCors({
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    });

    const swaggerPath = process.env.SWAGGER_PATH || 'api-docs';
    const config = new DocumentBuilder()
      .setTitle('Nexus Backend API')
      .setDescription('Swagger UI for Nexus backend endpoints')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(swaggerPath, app, document);

    await app.init();

    cachedApp = expressApp;
    return expressApp;
  } catch (error: any) {
    console.error('Failed to create app:', error);
    throw error;
  }
}

export default async function handler(req: any, res: any) {
  try {
    const app = await createApp();
    return app(req, res);
  } catch (error: any) {
    console.error('Handler error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error?.message,
    });
  }
}
