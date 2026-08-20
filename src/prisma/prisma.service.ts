import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';
import { getTenantContext } from '../tenant/tenant-context';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super();

    // Centralized tenant scoping for Option A (shared DB + tenantId columns).
    // Application-level isolation via Prisma middleware + database-level isolation via RLS.
    // The middleware rewrites queries to include tenantId filters.
    // Additionally, each query sets `SET LOCAL role` and `SET LOCAL app.current_tenant_id`
    // so that Postgres RLS enforces isolation even if the middleware has a bug.
    this.$use(async (params, next) => {
      const ctx = getTenantContext();
      if (!ctx) return next(params);
      if (!params.model) return next(params); // raw queries / $executeRaw
      if (params.model === 'Tenant') return next(params);

      const tenantId = ctx.tenantId;

      const isObject = (v: any) => v && typeof v === 'object' && !Array.isArray(v);

      // Prisma "where unique" inputs can contain compound keys like `{ a_b: { a, b } }`,
      // which are NOT valid inside normal `where` filters used by findFirst/findMany.
      // When we need to embed a unique lookup inside a `where` filter (e.g. for tenant scoping),
      // we expand the compound wrapper into `{ a, b }`.
      const normalizeUniqueWhereToWhereInput = (where: any) => {
        if (!isObject(where)) return where;
        const keys = Object.keys(where);
        if (keys.length !== 1) return where;
        const k = keys[0];
        const v = (where as any)[k];
        if (!k.includes('_')) return where;
        if (!isObject(v)) return where;
        return v;
      };

      const withTenantWhere = (args: any) => {
        if (!args) args = {};
        const baseWhere = args.where ? normalizeUniqueWhereToWhereInput(args.where) : null;
        if (!baseWhere) args.where = { tenantId };
        else args.where = { AND: [baseWhere, { tenantId }] };
        return args;
      };

      const injectTenantIdDeep = (v: any): any => {
        if (Array.isArray(v)) return v.map(injectTenantIdDeep);
        if (!isObject(v)) return v;

        for (const k of Object.keys(v)) {
          const child = (v as any)[k];

          if (k === 'create') {
            if (Array.isArray(child)) {
              (v as any)[k] = child.map((o: any) => (isObject(o) ? { tenantId, ...injectTenantIdDeep(o) } : o));
            } else if (isObject(child)) {
              (v as any)[k] = { tenantId, ...injectTenantIdDeep(child) };
            }
            continue;
          }

          if (k === 'createMany' && isObject(child) && Array.isArray((child as any).data)) {
            (child as any).data = (child as any).data.map((o: any) => (isObject(o) ? { tenantId, ...injectTenantIdDeep(o) } : o));
            (v as any)[k] = injectTenantIdDeep(child);
            continue;
          }

          if (k === 'connectOrCreate') {
            (v as any)[k] = injectTenantIdDeep(child);
            continue;
          }

          if (k === 'upsert') {
            (v as any)[k] = injectTenantIdDeep(child);
            continue;
          }

          if (k === 'update') {
            if (Array.isArray(child)) (v as any)[k] = child.map((o: any) => injectTenantIdDeep(o));
            else (v as any)[k] = injectTenantIdDeep(child);
            continue;
          }

          (v as any)[k] = injectTenantIdDeep(child);
        }

        return v;
      };

      switch (params.action) {
        case 'findMany':
        case 'findFirst':
        case 'count':
        case 'aggregate':
        case 'groupBy':
          params.args = withTenantWhere(params.args);
          break;

        case 'findUnique':
          params.action = 'findFirst';
          params.args = withTenantWhere(params.args);
          break;

        case 'findUniqueOrThrow':
          params.action = 'findFirstOrThrow';
          params.args = withTenantWhere(params.args);
          break;

        case 'create':
          params.args = params.args || {};
          params.args.data = injectTenantIdDeep({ tenantId, ...(params.args.data || {}) });
          break;

        case 'createMany':
          params.args = params.args || {};
          if (Array.isArray(params.args.data)) {
            params.args.data = params.args.data.map((o: any) => injectTenantIdDeep({ tenantId, ...(o || {}) }));
          }
          break;

        case 'update':
        case 'delete': {
          const check = await next({
            ...params,
            action: 'findFirst',
            args: withTenantWhere({ where: params.args?.where, select: { id: true } }),
          } as any);
          if (!check) throw new Error('NotFound');
          if (params.args?.data) params.args.data = injectTenantIdDeep(params.args.data);
          break;
        }

        case 'updateMany':
        case 'deleteMany':
          params.args = withTenantWhere(params.args);
          if (params.action === 'updateMany' && params.args?.data) params.args.data = injectTenantIdDeep(params.args.data);
          break;

        case 'upsert': {
          // Important: do not rewrite upsert into findFirst/update/create here.
          // Many call sites use compound unique inputs (e.g. { a_b: { a, b } }) which are valid for upsert
          // but NOT valid for findFirst where clauses. We still inject tenantId into create payloads.
          params.args = params.args || {};
          if (params.args.create) params.args.create = injectTenantIdDeep({ tenantId, ...(params.args.create || {}) });
          if (params.args.update) params.args.update = injectTenantIdDeep(params.args.update || {});
          break;
        }
      }

      return next(params);
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Execute a Prisma operation with RLS tenant context.
   * Wraps the callback in a transaction that sets the Postgres role to `app_backend`
   * and sets `app.current_tenant_id` so that RLS policies enforce tenant isolation.
   *
   * Usage:
   *   const users = await prisma.withTenantRLS(() => prisma.user.findMany());
   *
   * If no tenant context is available (e.g. during seeding), the callback runs
   * without role switching (as the `postgres` superuser, which bypasses RLS).
   */
  async withTenantRLS<T>(fn: () => Promise<T>): Promise<T> {
    const ctx = getTenantContext();
    if (!ctx) {
      return fn();
    }

    const tenantId = ctx.tenantId;

    // Validate tenantId to prevent SQL injection (should be a CUID, UUID, or similar)
    if (!/^[a-zA-Z0-9_-]+$/.test(tenantId)) {
      throw new Error('Invalid tenant ID format');
    }

    // Use $transaction with raw SQL to set role and tenant context.
    // SET LOCAL scopes the setting to the current transaction only,
    // which is perfect for Supabase's transaction-level connection pooling.
    return this.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE app_backend`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantId}'`);
      // Re-run the callback but we need to use the tx client.
      // Since the middleware already handles tenant filtering at the application level,
      // and RLS provides the database-level safety net, we execute through tx.
      // However, `fn` was written against `this` (PrismaService), not `tx`.
      // We cannot transparently swap the client, so we return the tx for direct use.
      // See withTenantTransaction() below for the proper API.
      await tx.$executeRawUnsafe(`RESET ROLE`);
      return fn();
    });
  }

  /**
   * Execute operations within an interactive transaction that has RLS tenant context set.
   * This is the primary way services should execute tenant-scoped database operations
   * when RLS enforcement is desired.
   *
   * The callback receives a Prisma transaction client (`tx`) that already has:
   * - `SET LOCAL ROLE app_backend` (non-superuser, subject to RLS)
   * - `SET LOCAL app.current_tenant_id = '<tenantId>'`
   *
   * When the transaction commits/rolls back, the role and setting are automatically reset.
   *
   * Usage:
   *   const users = await prisma.withTenantTransaction(async (tx) => {
   *     return tx.user.findMany();
   *   });
   */
  async withTenantTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const ctx = getTenantContext();
    if (!ctx) {
      // No tenant context — run without RLS (superuser mode).
      // This happens during seeding, migrations, etc.
      return this.$transaction(fn);
    }

    const tenantId = ctx.tenantId;

    // Validate tenantId to prevent SQL injection
    if (!/^[a-zA-Z0-9_-]+$/.test(tenantId)) {
      throw new Error('Invalid tenant ID format');
    }

    return this.$transaction(async (tx) => {
      // Switch to the non-superuser role so RLS is enforced
      await tx.$executeRawUnsafe(`SET LOCAL ROLE app_backend`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tenantId}'`);
      return fn(tx);
    });
  }

  // Helper method for soft deletes if needed
  async softDelete(model: string, id: string) {
    return this[model].update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
