export type ViewMode = 'single' | 'team' | 'global';

export const ALL_PAGE_KEYS = [
  'overview', 'dashboard', 'strategic-alignment', 'portfolios',
  'requests', 'projects', 'financials', 'capacity', 'okrs',
  'roadmaps', 'raid', 'templates', 'timesheets', 'team', 'beacon', 'settings',
] as const;

export type PageKey = (typeof ALL_PAGE_KEYS)[number];

export interface RolePermissions {
  pages: Record<string, boolean>;
  canEdit: Record<string, boolean>;
}

// Legacy: used when assigning per-user permissions to new non-admin users
export const DEFAULT_PAGES: Record<string, ViewMode> = {
  dashboard: 'single',
  projects: 'single',
  requests: 'single',
  raid: 'single',
  timesheets: 'single',
};

export function allPagesGlobal(): Record<string, ViewMode> {
  return Object.fromEntries(ALL_PAGE_KEYS.map(k => [k, 'global' as ViewMode]));
}

function allPages(value: boolean): Record<string, boolean> {
  return Object.fromEntries(ALL_PAGE_KEYS.map(k => [k, value]));
}

function pages(enabled: string[]): Record<string, boolean> {
  const result = allPages(false);
  for (const key of enabled) result[key] = true;
  return result;
}

export const DEFAULT_ROLE_PERMISSIONS: Record<string, RolePermissions> = {
  Manager: {
    pages: allPages(true),
    canEdit: {
      ...allPages(true),
      settings: false,
    },
  },
  Executive: {
    pages: pages(['overview', 'dashboard', 'strategic-alignment', 'portfolios', 'requests', 'projects', 'financials', 'capacity', 'okrs', 'roadmaps', 'raid', 'team', 'beacon']),
    canEdit: pages(['dashboard', 'strategic-alignment', 'portfolios', 'requests', 'projects', 'okrs', 'roadmaps', 'raid', 'beacon']),
  },
  Engineering: {
    pages: pages(['dashboard', 'requests', 'projects', 'capacity', 'okrs', 'roadmaps', 'raid', 'templates', 'timesheets']),
    canEdit: pages(['dashboard', 'requests', 'projects', 'okrs', 'roadmaps', 'raid', 'templates', 'timesheets']),
  },
  Product: {
    pages: pages(['overview', 'dashboard', 'strategic-alignment', 'portfolios', 'requests', 'projects', 'okrs', 'roadmaps', 'raid', 'templates', 'beacon']),
    canEdit: pages(['dashboard', 'strategic-alignment', 'portfolios', 'requests', 'projects', 'okrs', 'roadmaps', 'raid', 'templates', 'beacon']),
  },
  IT: {
    pages: pages(['dashboard', 'requests', 'projects', 'capacity', 'raid', 'templates', 'timesheets', 'settings', 'beacon']),
    canEdit: pages(['dashboard', 'requests', 'projects', 'capacity', 'raid', 'templates', 'timesheets', 'settings', 'beacon']),
  },
  Operations: {
    pages: pages(['overview', 'dashboard', 'portfolios', 'requests', 'projects', 'financials', 'capacity', 'raid', 'timesheets', 'team']),
    canEdit: pages(['dashboard', 'requests', 'projects', 'capacity', 'raid', 'timesheets']),
  },
  HR: {
    pages: pages(['dashboard', 'requests', 'capacity', 'timesheets', 'team']),
    canEdit: pages(['dashboard', 'requests', 'capacity', 'timesheets', 'team']),
  },
  Finance: {
    pages: pages(['overview', 'dashboard', 'portfolios', 'requests', 'projects', 'financials', 'timesheets']),
    canEdit: pages(['dashboard', 'financials']),
  },
};
