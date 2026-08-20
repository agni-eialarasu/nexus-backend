import { AsyncLocalStorage } from 'node:async_hooks';

export type TenantContext = {
  tenantId: string;
  tenantSlug: string;
};

const als = new AsyncLocalStorage<TenantContext>();

export function getTenantContext(): TenantContext | undefined {
  return als.getStore();
}

export function runWithTenantContext<T>(ctx: TenantContext, fn: () => T): T {
  return als.run(ctx, fn);
}


