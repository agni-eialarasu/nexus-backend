import { getTenantContext } from './tenant-context';

export function requireTenantId(): string {
  const ctx = getTenantContext();
  if (!ctx?.tenantId) throw new Error('Missing tenant context (tenantId)');
  return ctx.tenantId;
}

export function requireTenantSlug(): string {
  const ctx = getTenantContext();
  if (!ctx?.tenantSlug) throw new Error('Missing tenant context (tenantSlug)');
  return ctx.tenantSlug;
}


