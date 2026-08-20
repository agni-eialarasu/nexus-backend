import { ALL_PAGE_KEYS, RolePermissions } from '../users/permissions.constants';

// ---- Tenant / email helpers ----

const SECOND_LEVEL_TLDS = new Set([
  'co.uk', 'com.au', 'com.br', 'com.mx', 'com.sg', 'com.hk',
  'co.nz', 'co.jp', 'co.in', 'co.za',
]);

const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com',
  'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'live.com',
  'msn.com', 'yahoo.co.uk', 'yahoo.ca', 'yahoo.com.au',
  'hotmail.co.uk', 'outlook.co.uk',
]);

function deriveTenantSlugFromDomain(domain: string): string | null {
  const normalized = domain.toLowerCase().trim();
  if (!normalized) return null;
  const parts = normalized.split('.').filter(Boolean);
  if (parts.length === 0) return null;
  let base = '';
  if (parts.length === 1) {
    base = parts[0];
  } else {
    const lastTwo = parts.slice(-2).join('.');
    if (SECOND_LEVEL_TLDS.has(lastTwo) && parts.length >= 3) {
      base = parts[parts.length - 3];
    } else {
      base = parts[parts.length - 2];
    }
  }
  const slug = base.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || null;
}

export function resolveTenantFromEmail(email: string | undefined | null): string | null {
  if (!email) return null;
  const atIndex = email.lastIndexOf('@');
  if (atIndex === -1) return null;
  const domain = email.slice(atIndex + 1);
  if (!domain) return null;
  if (PUBLIC_EMAIL_DOMAINS.has(domain.toLowerCase().trim())) return null;
  return deriveTenantSlugFromDomain(domain);
}

export function extractEmailFromJwtClaims(decoded: any): string | null {
  const email =
    decoded?.email ||
    decoded?.user_metadata?.email ||
    decoded?.app_metadata?.email ||
    decoded?.user_metadata?.user_email ||
    decoded?.app_metadata?.user_email;
  if (!email) return null;
  return String(email).trim().toLowerCase();
}

export function extractGroupsFromJwtClaims(decoded: any): string[] {
  const rawGroups = [
    decoded?.groups,
    decoded?.app_metadata?.groups,
    decoded?.user_metadata?.groups,
    decoded?.app_metadata?.custom_claims?.groups,
    decoded?.user_metadata?.custom_claims?.groups,
    decoded?.app_metadata?.ad_groups,
    decoded?.user_metadata?.ad_groups,
    decoded?.app_metadata?.azure_groups,
    decoded?.user_metadata?.azure_groups,
  ];
  const flattened = rawGroups
    .flatMap((value) => (Array.isArray(value) ? value : value ? [value] : []))
    .map((value) => String(value).trim())
    .filter(Boolean);
  return Array.from(new Set(flattened));
}

export function getIssuerSources(decoded: any) {
  return {
    topLevel: decoded?.iss,
    userMetadata: decoded?.user_metadata?.iss,
    appMetadata: decoded?.app_metadata?.iss,
    userCustom: decoded?.user_metadata?.custom_claims?.iss,
    appCustom: decoded?.app_metadata?.custom_claims?.iss,
  };
}

export function extractSsoIssuerId(decoded: any): string | null {
  const sources = getIssuerSources(decoded);
  const issuer =
    sources.userMetadata ||
    sources.appMetadata ||
    sources.userCustom ||
    sources.appCustom;
  if (process.env.DEBUG_SSO === '1') {
    console.log('[SSO] issuer source', sources);
  }
  if (!issuer || typeof issuer !== 'string') return null;
  return issuer.trim().toLowerCase();
}

/** @deprecated Use extractSsoIssuerId instead */
export const extractAzureTenantIdFromIssuer = extractSsoIssuerId;

// ---- Permission resolution ----

/**
 * Resolve effective permissions for a user.
 * Priority: isOrgAdmin (full access) > role permissions > user-level overrides.
 */
export function resolvePermissions(dbUser: any): RolePermissions {
  if (!dbUser) return { pages: {}, canEdit: {} };

  // Org admins get full access to everything
  if (dbUser.isOrgAdmin) {
    const all: Record<string, boolean> = {};
    for (const k of ALL_PAGE_KEYS) all[k] = true;
    return { pages: { ...all }, canEdit: { ...all } };
  }

  // Start with role permissions
  const rolePerms = dbUser.tenantRole?.permissions as RolePermissions | null;
  const resolved: RolePermissions = {
    pages: { ...(rolePerms?.pages || {}) },
    canEdit: { ...(rolePerms?.canEdit || {}) },
  };

  // Apply per-user overrides (supports both legacy ViewMode strings and new booleans)
  const userPerms = dbUser.permissions as any;
  if (userPerms?.pages) {
    for (const [page, value] of Object.entries(userPerms.pages)) {
      resolved.pages[page] = !!value;
    }
  }
  if (userPerms?.canEdit) {
    for (const [page, value] of Object.entries(userPerms.canEdit)) {
      resolved.canEdit[page] = !!value;
    }
  }

  return resolved;
}

/**
 * Check whether the requesting user has access to view a page.
 */
export function canAccessPage(req: any, page: string): boolean {
  return resolvePermissions(req?.dbUser).pages[page] === true;
}

/**
 * Check whether the requesting user can create/update/delete on a page.
 */
export function canEditPage(req: any, page: string): boolean {
  return resolvePermissions(req?.dbUser).canEdit[page] === true;
}

/**
 * Check whether the request is from an org admin (super-admin).
 * Use this ONLY for genuinely admin-only operations (role management, org settings).
 */
export function isAdminRequest(req: any): boolean {
  return !!req?.dbUser?.isOrgAdmin;
}

// ---- Legacy stubs (avoid breaking imports) ----

export function getGroupsFromReq(req: any): string[] {
  return [];
}

export function resolveTenantFromGroups(_groups: string[]): string | null {
  return null;
}

export function getTenantGroupMap(): Map<string, string> {
  return new Map();
}
