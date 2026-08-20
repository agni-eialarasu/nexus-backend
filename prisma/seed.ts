// @ts-nocheck
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
let CURRENT_TENANT_ID: string | null = null;

function enableTenantMiddleware() {
  prisma.$use(async (params, next) => {
    if (!CURRENT_TENANT_ID) return next(params);
    if (!params.model) return next(params);
    if (params.model === 'Tenant') return next(params);

    const tenantId = CURRENT_TENANT_ID;
    const isObject = (v: any) => v && typeof v === 'object' && !Array.isArray(v);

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
          if (Array.isArray(child)) (v as any)[k] = child.map((o: any) => (isObject(o) ? { tenantId, ...injectTenantIdDeep(o) } : o));
          else if (isObject(child)) (v as any)[k] = { tenantId, ...injectTenantIdDeep(child) };
          continue;
        }

        if (k === 'createMany' && isObject(child) && Array.isArray((child as any).data)) {
          (child as any).data = (child as any).data.map((o: any) => (isObject(o) ? { tenantId, ...injectTenantIdDeep(o) } : o));
          (v as any)[k] = injectTenantIdDeep(child);
          continue;
        }

        if (k === 'connectOrCreate' || k === 'upsert' || k === 'update') {
          (v as any)[k] = injectTenantIdDeep(child);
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
        if (Array.isArray(params.args.data)) params.args.data = params.args.data.map((o: any) => injectTenantIdDeep({ tenantId, ...(o || {}) }));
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
        // Do not rewrite upsert into findFirst/update/create here.
        // Many call sites use compound unique inputs which are valid for upsert but not for findFirst where clauses.
        params.args = params.args || {};
        if (params.args.create) params.args.create = injectTenantIdDeep({ tenantId, ...(params.args.create || {}) });
        if (params.args.update) params.args.update = injectTenantIdDeep(params.args.update || {});
        break;
      }
    }

    return next(params);
  });
}

enableTenantMiddleware();

// ===== CONFIGURE THIS =====
const TARGET_TENANT_ID = 'cmlit8w860000kgmzhrquo79g';
// ===========================

async function main() {
  // Verify tenant exists
  const tenant = await (prisma as any).tenant.findUnique({ where: { id: TARGET_TENANT_ID } });
  if (!tenant) {
    console.error(`Tenant ${TARGET_TENANT_ID} not found. Aborting.`);
    process.exit(1);
  }
  console.log(`Seeding tenant: ${tenant.name} (${tenant.id})`);

  // Seed default TenantRoles
  const defaultRoleNames = ['Manager', 'IT', 'Engineering', 'Product', 'Operations', 'Executive', 'HR', 'Finance'];
  for (const roleName of defaultRoleNames) {
    await (prisma as any).tenantRole.upsert({
      where: { tenantId_name: { tenantId: TARGET_TENANT_ID, name: roleName } },
      update: {},
      create: { tenantId: TARGET_TENANT_ID, name: roleName },
    });
  }
  console.log(`Seeded ${defaultRoleNames.length} default roles.`);

  // Seed demo data under the target tenant.
  CURRENT_TENANT_ID = TARGET_TENANT_ID;

  // Deterministic IDs so the seed is idempotent.
  const USERS = {
    admin: 'demo_user_admin',
    pm: 'demo_user_pm',
    dev: 'demo_user_dev',
    rm: 'demo_user_rm',
    viewer: 'demo_user_viewer',
    eng2: 'demo_user_eng2',
    eng3: 'demo_user_eng3',
    design: 'demo_user_design',
    data: 'demo_user_data',
    qa: 'demo_user_qa',
    fin: 'demo_user_fin',
  } as const;

  const PORTFOLIOS = {
    core: 'demo_portfolio_core',
    growth: 'demo_portfolio_growth',
    infra: 'demo_portfolio_infra',
    security: 'demo_portfolio_security',
    ops: 'demo_portfolio_ops',
    finance: 'demo_portfolio_finance',
    clinical: 'demo_portfolio_clinical',
  } as const;

  const STRATEGIES = {
    modernize: 'demo_strategy_modernize',
    growth: 'demo_strategy_growth',
  } as const;

  const CATEGORIES = {
    tech: 'demo_category_tech',
    ops: 'demo_category_ops',
    growth: 'demo_category_growth',
  } as const;

  const PROJECTS = {
    ehr: 'demo_project_ehr',
    data: 'demo_project_data',
    portal: 'demo_project_portal',
    infra1: 'demo_project_infra_iam',
    infra2: 'demo_project_infra_network',
    infra3: 'demo_project_infra_observability',
    sec1: 'demo_project_sec_mfa',
    sec2: 'demo_project_sec_siem',
    sec3: 'demo_project_sec_pentest',
    ops1: 'demo_project_ops_incident',
    ops2: 'demo_project_ops_ci',
    ops3: 'demo_project_ops_kpi',
    fin1: 'demo_project_fin_costmodel',
    fin2: 'demo_project_fin_chargeback',
    fin3: 'demo_project_fin_forecast',
    clin1: 'demo_project_clin_intake',
    clin2: 'demo_project_clin_scheduling',
    clin3: 'demo_project_clin_billing',
  } as const;

  // Company budget (singleton)
  await (prisma as any).companyBudget.upsert({
    where: { id: 'company' },
    update: {
      fiscalYear: new Date().getFullYear(),
      currency: 'USD',
      totalBudget: 10_000_000,
    },
    create: {
      id: 'company',
      fiscalYear: new Date().getFullYear(),
      currency: 'USD',
      totalBudget: 10_000_000,
    },
  });

  // Users
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'admin@demo.nexus.local' } },
    update: {
      role: 'ADMIN',
      cognitoGroups: ['admin'],
      displayName: 'Demo Admin',
      department: 'IT',
    },
    create: {
      id: USERS.admin,
      email: 'admin@demo.nexus.local',
      role: 'ADMIN',
      cognitoGroups: ['admin'],
      displayName: 'Demo Admin',
      department: 'IT',
      status: 'ACTIVE',
    },
  });

  // Extra demo users (to make capacity/assignments/OKRs feel real)
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'eng2@demo.nexus.local' } },
    update: { role: 'TEAM_MEMBER', cognitoGroups: ['engineering'], displayName: 'Demo Engineer II', department: 'Engineering', capacity: 160, costRate: 110 },
    create: {
      id: USERS.eng2,
      email: 'eng2@demo.nexus.local',
      role: 'TEAM_MEMBER',
      cognitoGroups: ['engineering'],
      displayName: 'Demo Engineer II',
      department: 'Engineering',
      status: 'ACTIVE',
      capacity: 160,
      costRate: 110,
    },
  });
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'eng3@demo.nexus.local' } },
    update: { role: 'TEAM_MEMBER', cognitoGroups: ['engineering'], displayName: 'Demo Engineer III', department: 'Engineering', capacity: 160, costRate: 145 },
    create: {
      id: USERS.eng3,
      email: 'eng3@demo.nexus.local',
      role: 'TEAM_MEMBER',
      cognitoGroups: ['engineering'],
      displayName: 'Demo Engineer III',
      department: 'Engineering',
      status: 'ACTIVE',
      capacity: 160,
      costRate: 145,
    },
  });
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'design@demo.nexus.local' } },
    update: { role: 'TEAM_MEMBER', cognitoGroups: ['design'], displayName: 'Demo Designer', department: 'Design', capacity: 140, costRate: 95 },
    create: {
      id: USERS.design,
      email: 'design@demo.nexus.local',
      role: 'TEAM_MEMBER',
      cognitoGroups: ['design'],
      displayName: 'Demo Designer',
      department: 'Design',
      status: 'ACTIVE',
      capacity: 140,
      costRate: 95,
    },
  });
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'data@demo.nexus.local' } },
    update: { role: 'TEAM_MEMBER', cognitoGroups: ['data'], displayName: 'Demo Data Analyst', department: 'Analytics', capacity: 150, costRate: 105 },
    create: {
      id: USERS.data,
      email: 'data@demo.nexus.local',
      role: 'TEAM_MEMBER',
      cognitoGroups: ['data'],
      displayName: 'Demo Data Analyst',
      department: 'Analytics',
      status: 'ACTIVE',
      capacity: 150,
      costRate: 105,
    },
  });
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'qa@demo.nexus.local' } },
    update: { role: 'TEAM_MEMBER', cognitoGroups: ['qa'], displayName: 'Demo QA', department: 'Engineering', capacity: 160, costRate: 90 },
    create: {
      id: USERS.qa,
      email: 'qa@demo.nexus.local',
      role: 'TEAM_MEMBER',
      cognitoGroups: ['qa'],
      displayName: 'Demo QA',
      department: 'Engineering',
      status: 'ACTIVE',
      capacity: 160,
      costRate: 90,
    },
  });
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'finance@demo.nexus.local' } },
    update: { role: 'VIEWER', cognitoGroups: ['finance'], displayName: 'Demo Finance', department: 'Finance' },
    create: {
      id: USERS.fin,
      email: 'finance@demo.nexus.local',
      role: 'VIEWER',
      cognitoGroups: ['finance'],
      displayName: 'Demo Finance',
      department: 'Finance',
      status: 'ACTIVE',
    },
  });

  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'pm@demo.nexus.local' } },
    update: { role: 'PROJECT_MANAGER', cognitoGroups: ['pmo'], displayName: 'Demo PM', department: 'PMO' },
    create: {
      id: USERS.pm,
      email: 'pm@demo.nexus.local',
      role: 'PROJECT_MANAGER',
      cognitoGroups: ['pmo'],
      displayName: 'Demo PM',
      department: 'PMO',
      status: 'ACTIVE',
    },
  });

  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'dev@demo.nexus.local' } },
    update: { role: 'TEAM_MEMBER', cognitoGroups: ['engineering'], displayName: 'Demo Engineer', department: 'Engineering' },
    create: {
      id: USERS.dev,
      email: 'dev@demo.nexus.local',
      role: 'TEAM_MEMBER',
      cognitoGroups: ['engineering'],
      displayName: 'Demo Engineer',
      department: 'Engineering',
      status: 'ACTIVE',
      capacity: 160,
      costRate: 125,
    },
  });

  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'rm@demo.nexus.local' } },
    update: { role: 'RESOURCE_MANAGER', cognitoGroups: ['resources'], displayName: 'Demo Resource Manager', department: 'Operations' },
    create: {
      id: USERS.rm,
      email: 'rm@demo.nexus.local',
      role: 'RESOURCE_MANAGER',
      cognitoGroups: ['resources'],
      displayName: 'Demo Resource Manager',
      department: 'Operations',
      status: 'ACTIVE',
    },
  });

  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: CURRENT_TENANT_ID!, email: 'viewer@demo.nexus.local' } },
    update: { role: 'VIEWER', cognitoGroups: ['viewers'], displayName: 'Demo Viewer', department: 'Finance' },
    create: {
      id: USERS.viewer,
      email: 'viewer@demo.nexus.local',
      role: 'VIEWER',
      cognitoGroups: ['viewers'],
      displayName: 'Demo Viewer',
      department: 'Finance',
      status: 'ACTIVE',
    },
  });

  // Strategic categories + strategies
  await prisma.strategicCategory.upsert({
    where: { id: CATEGORIES.tech },
    update: {},
    create: { id: CATEGORIES.tech, name: 'Technology Modernization', description: 'Modernize core platforms', color: '#2563eb' },
  });
  await prisma.strategicCategory.upsert({
    where: { id: CATEGORIES.ops },
    update: {},
    create: { id: CATEGORIES.ops, name: 'Operational Excellence', description: 'Improve delivery + reliability', color: '#059669' },
  });
  await prisma.strategicCategory.upsert({
    where: { id: CATEGORIES.growth },
    update: {},
    create: { id: CATEGORIES.growth, name: 'Growth & Innovation', description: 'Increase access + patient experience', color: '#f59e0b' },
  });

  await prisma.strategy.upsert({
    where: { id: STRATEGIES.modernize },
    update: {},
    create: {
      id: STRATEGIES.modernize,
      name: 'Modernize Clinical Platforms',
      description: 'Reduce manual workflows and increase clinician efficiency.',
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });
  await prisma.strategy.upsert({
    where: { id: STRATEGIES.growth },
    update: {},
    create: {
      id: STRATEGIES.growth,
      name: 'Patient Growth & Access',
      description: 'Increase access to care and improve patient experience.',
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  // Portfolios
  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.core },
    update: {},
    create: {
      id: PORTFOLIOS.core,
      name: 'Core Platforms',
      description: 'Core enterprise systems, clinical workflows, data foundations.',
      ownerId: USERS.pm,
      status: 'ACTIVE',
      strategicAlignment: 'Technology Modernization',
      totalBudget: 2500000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.growth },
    update: {},
    create: {
      id: PORTFOLIOS.growth,
      name: 'Patient Experience & Growth',
      description: 'Digital experiences, access, engagement.',
      ownerId: USERS.pm,
      status: 'ACTIVE',
      strategicAlignment: 'Growth & Innovation',
      totalBudget: 1800000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.infra },
    update: {},
    create: {
      id: PORTFOLIOS.infra,
      name: 'Infrastructure & Reliability',
      description: 'Core infrastructure, platform reliability, observability, and resilience.',
      ownerId: USERS.pm,
      status: 'ACTIVE',
      strategicAlignment: 'Technology Modernization',
      totalBudget: 1200000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.security },
    update: {},
    create: {
      id: PORTFOLIOS.security,
      name: 'Security & Compliance',
      description: 'Protect patient data, strengthen identity, and improve monitoring/response.',
      ownerId: USERS.pm,
      status: 'ACTIVE',
      strategicAlignment: 'Operational Excellence',
      totalBudget: 950000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.ops },
    update: {},
    create: {
      id: PORTFOLIOS.ops,
      name: 'Delivery Excellence',
      description: 'Improve delivery operations, metrics, and tooling for faster, safer releases.',
      ownerId: USERS.pm,
      status: 'ACTIVE',
      strategicAlignment: 'Operational Excellence',
      totalBudget: 650000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.finance },
    update: {},
    create: {
      id: PORTFOLIOS.finance,
      name: 'Finance Modernization',
      description: 'Forecasting, cost models, and chargebacks to improve financial visibility.',
      ownerId: USERS.fin,
      status: 'PLANNING',
      strategicAlignment: 'Operational Excellence',
      totalBudget: 500000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 1, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  await prisma.portfolio.upsert({
    where: { id: PORTFOLIOS.clinical },
    update: {},
    create: {
      id: PORTFOLIOS.clinical,
      name: 'Clinical Operations',
      description: 'Reduce admin burden and improve clinic workflows end-to-end.',
      ownerId: USERS.pm,
      status: 'ACTIVE',
      strategicAlignment: 'Technology Modernization',
      totalBudget: 1400000,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
    },
  });

  // Portfolio ↔ Strategic Alignment mapping (many-to-many)
  // Ensure every seeded portfolio has at least one strategic alignment, and allow multiple.
  const PORTFOLIO_ALIGNMENTS: Record<string, string[]> = {
    [PORTFOLIOS.core]: [CATEGORIES.tech],
    [PORTFOLIOS.infra]: [CATEGORIES.tech, CATEGORIES.ops],
    [PORTFOLIOS.clinical]: [CATEGORIES.tech],
    [PORTFOLIOS.security]: [CATEGORIES.ops],
    [PORTFOLIOS.ops]: [CATEGORIES.ops],
    [PORTFOLIOS.finance]: [CATEGORIES.ops],
    [PORTFOLIOS.growth]: [CATEGORIES.growth],
  };

  for (const [portfolioId, categoryIds] of Object.entries(PORTFOLIO_ALIGNMENTS)) {
    for (const strategicCategoryId of categoryIds) {
      await (prisma as any).portfolioStrategicCategory.upsert({
        where: { portfolioId_strategicCategoryId: { portfolioId, strategicCategoryId } },
        update: {},
        create: { portfolioId, strategicCategoryId },
      });
    }
  }

  // Projects
  await prisma.project.upsert({
    where: { id: PROJECTS.ehr },
    update: {},
    create: {
      id: PROJECTS.ehr,
      name: 'EHR Workflow Automation',
      description: 'Automate high-friction clinical workflows and reduce documentation burden.',
      status: 'ACTIVE',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.core,
      strategicCategoryId: CATEGORIES.tech,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.dev,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 15)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 5, 30)),
      percentComplete: 42,
      budgetedCost: 900000,
      tags: ['ehr', 'automation', 'clinical'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.data },
    update: {},
    create: {
      id: PROJECTS.data,
      name: 'Data Platform Foundation',
      description: 'Build secure analytics foundation and standardized metrics.',
      status: 'ON_TRACK',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.core,
      strategicCategoryId: CATEGORIES.tech,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.dev,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 1, 1)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 8, 15)),
      percentComplete: 23,
      budgetedCost: 650000,
      tags: ['data', 'analytics'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.portal },
    update: {},
    create: {
      id: PROJECTS.portal,
      name: 'Patient Portal Improvements',
      description: 'Improve portal onboarding, scheduling and messaging.',
      status: 'AT_RISK',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.growth,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.growth,
      leadUserId: USERS.dev,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 10)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 4, 30)),
      percentComplete: 55,
      budgetedCost: 500000,
      tags: ['portal', 'ux'],
    },
  });

  // Extra demo projects to make funding allocations/spend graphs feel real
  await prisma.project.upsert({
    where: { id: PROJECTS.infra1 },
    update: {},
    create: {
      id: PROJECTS.infra1,
      name: 'Identity & Access Platform (IAM)',
      description: 'Centralize SSO, provisioning, and audit trails for key systems.',
      status: 'ACTIVE',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.infra,
      strategicCategoryId: CATEGORIES.tech,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.eng3,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 20)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 7, 30)),
      percentComplete: 35,
      budgetedCost: 420000,
      tags: ['infra', 'iam', 'sso'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.infra2 },
    update: {},
    create: {
      id: PROJECTS.infra2,
      name: 'Network Segmentation Refresh',
      description: 'Reduce blast radius and modernize network policies across environments.',
      status: 'ON_HOLD',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.infra,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.eng2,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 1)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 9, 15)),
      percentComplete: 12,
      budgetedCost: 180000,
      tags: ['infra', 'network'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.infra3 },
    update: {},
    create: {
      id: PROJECTS.infra3,
      name: 'Unified Observability (Logs/Metrics/Traces)',
      description: 'Standardize telemetry and dashboards for critical apps.',
      status: 'COMPLETED',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.infra,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.data,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 5)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 4, 15)),
      actualEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 4, 10)),
      percentComplete: 100,
      budgetedCost: 250000,
      // Completed but did NOT use full allocation
      tags: ['infra', 'observability'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.sec1 },
    update: {},
    create: {
      id: PROJECTS.sec1,
      name: 'MFA Everywhere',
      description: 'Enforce MFA for all privileged and clinical-facing applications.',
      status: 'ON_TRACK',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.security,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.qa,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 1, 10)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 5, 30)),
      percentComplete: 60,
      budgetedCost: 160000,
      tags: ['security', 'mfa'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.sec2 },
    update: {},
    create: {
      id: PROJECTS.sec2,
      name: 'SIEM Expansion',
      description: 'Improve detection coverage and centralize incident response workflows.',
      status: 'AT_RISK',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.security,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.eng2,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 25)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 6, 15)),
      percentComplete: 48,
      budgetedCost: 310000,
      tags: ['security', 'siem'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.sec3 },
    update: {},
    create: {
      id: PROJECTS.sec3,
      name: 'Annual Pen Test Program',
      description: 'Run pen tests against top apps and remediate critical findings.',
      status: 'PLANNING',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.security,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.qa,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 5, 1)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 10, 1)),
      percentComplete: 5,
      budgetedCost: 90000,
      tags: ['security', 'pentest'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.ops1 },
    update: {},
    create: {
      id: PROJECTS.ops1,
      name: 'Incident Workflow Cleanup',
      description: 'Standardize incident templates and reduce time-to-detect/resolve.',
      status: 'COMPLETED',
      priority: 'LOW',
      portfolioId: PORTFOLIOS.ops,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.rm,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 3)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 1)),
      actualEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 1, 25)),
      percentComplete: 100,
      budgetedCost: 45000,
      // Completed and used full allocation
      tags: ['ops', 'incident'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.ops2 },
    update: {},
    create: {
      id: PROJECTS.ops2,
      name: 'CI/CD Reliability Improvements',
      description: 'Reduce flaky builds and speed up pipelines.',
      status: 'ACTIVE',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.ops,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.dev,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 10)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 7, 1)),
      percentComplete: 41,
      budgetedCost: 120000,
      tags: ['ops', 'cicd'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.ops3 },
    update: {},
    create: {
      id: PROJECTS.ops3,
      name: 'Delivery KPI Dashboard',
      description: 'Create a single source of truth for delivery health metrics.',
      status: 'ON_TRACK',
      priority: 'LOW',
      portfolioId: PORTFOLIOS.ops,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.data,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 3, 1)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 8, 1)),
      percentComplete: 28,
      budgetedCost: 85000,
      tags: ['ops', 'metrics'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.fin1 },
    update: {},
    create: {
      id: PROJECTS.fin1,
      name: 'Project Cost Model',
      description: 'Define how projects roll up into portfolio spend for finance reporting.',
      status: 'PLANNING',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.finance,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.fin,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 1)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 5, 15)),
      percentComplete: 10,
      budgetedCost: 75000,
      tags: ['finance', 'cost'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.fin2 },
    update: {},
    create: {
      id: PROJECTS.fin2,
      name: 'Chargeback Automation',
      description: 'Allocate shared costs by department and automate monthly chargebacks.',
      status: 'ACTIVE',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.finance,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.fin,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 3, 1)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 9, 1)),
      percentComplete: 22,
      budgetedCost: 190000,
      tags: ['finance', 'chargeback'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.fin3 },
    update: {},
    create: {
      id: PROJECTS.fin3,
      name: 'Forecasting Enhancements',
      description: 'Improve forecasts with scenario-based planning and better inputs.',
      status: 'ON_HOLD',
      priority: 'LOW',
      portfolioId: PORTFOLIOS.finance,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.fin,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 4, 15)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 15)),
      percentComplete: 8,
      budgetedCost: 110000,
      tags: ['finance', 'forecast'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.clin1 },
    update: {},
    create: {
      id: PROJECTS.clin1,
      name: 'Intake Form Modernization',
      description: 'Reduce intake time and improve data quality via modern forms.',
      status: 'ACTIVE',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.clinical,
      strategicCategoryId: CATEGORIES.tech,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.design,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 12)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 5, 1)),
      percentComplete: 52,
      budgetedCost: 360000,
      tags: ['clinical', 'intake'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.clin2 },
    update: {},
    create: {
      id: PROJECTS.clin2,
      name: 'Scheduling Optimization',
      description: 'Increase visit fill rate by improving scheduling workflows and reminders.',
      status: 'ON_TRACK',
      priority: 'MEDIUM',
      portfolioId: PORTFOLIOS.clinical,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.growth,
      leadUserId: USERS.dev,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 1, 15)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 7, 30)),
      percentComplete: 33,
      budgetedCost: 280000,
      tags: ['clinical', 'scheduling'],
    },
  });

  await prisma.project.upsert({
    where: { id: PROJECTS.clin3 },
    update: {},
    create: {
      id: PROJECTS.clin3,
      name: 'Billing Workflow Cleanup',
      description: 'Reduce denials by improving coding assistance and claim validation.',
      status: 'AT_RISK',
      priority: 'HIGH',
      portfolioId: PORTFOLIOS.clinical,
      strategicCategoryId: CATEGORIES.ops,
      strategyId: STRATEGIES.modernize,
      leadUserId: USERS.data,
      managerUserId: USERS.pm,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 5)),
      plannedEndDate: new Date(Date.UTC(new Date().getUTCFullYear(), 9, 30)),
      percentComplete: 40,
      budgetedCost: 320000,
      tags: ['clinical', 'billing'],
    },
  });

  // Ensure every non-Jira project has a budget allocation in seed data.
  // (Jira-linked projects are allowed to start without a budget and be manually adjusted.)
  await prisma.project.updateMany({
    where: {
      jiraKey: null,
      OR: [{ budgetedCost: null }, { budgetedCost: 0 }],
    },
    data: {
      budgetedCost: 50000,
    },
  });

  // Boards + Kanban cards
  await prisma.board.upsert({
    where: { id: 'demo_board_ehr' },
    update: {},
    create: { id: 'demo_board_ehr', projectId: PROJECTS.ehr, name: 'EHR Kanban', type: 'KANBAN', columns: { columns: ['Backlog', 'In Progress', 'Review', 'Done'] } as any },
  });
  await prisma.board.upsert({
    where: { id: 'demo_board_data' },
    update: {},
    create: { id: 'demo_board_data', projectId: PROJECTS.data, name: 'Data Platform Kanban', type: 'KANBAN', columns: { columns: ['Backlog', 'In Progress', 'Review', 'Done'] } as any },
  });
  await prisma.board.upsert({
    where: { id: 'demo_board_portal' },
    update: {},
    create: { id: 'demo_board_portal', projectId: PROJECTS.portal, name: 'Portal Kanban', type: 'KANBAN', columns: { columns: ['Backlog', 'In Progress', 'Review', 'Done'] } as any },
  });

  const EXTRA_BOARDS: Array<{ id: string; projectId: string; name: string }> = [
    { id: 'demo_board_infra_iam', projectId: PROJECTS.infra1, name: 'IAM Kanban' },
    { id: 'demo_board_infra_network', projectId: PROJECTS.infra2, name: 'Network Kanban' },
    { id: 'demo_board_infra_obs', projectId: PROJECTS.infra3, name: 'Observability Kanban' },
    { id: 'demo_board_sec_mfa', projectId: PROJECTS.sec1, name: 'MFA Kanban' },
    { id: 'demo_board_sec_siem', projectId: PROJECTS.sec2, name: 'SIEM Kanban' },
    { id: 'demo_board_sec_pentest', projectId: PROJECTS.sec3, name: 'Pen Test Kanban' },
    { id: 'demo_board_ops_incident', projectId: PROJECTS.ops1, name: 'Incident Ops Kanban' },
    { id: 'demo_board_ops_cicd', projectId: PROJECTS.ops2, name: 'CI/CD Kanban' },
    { id: 'demo_board_ops_kpi', projectId: PROJECTS.ops3, name: 'KPI Kanban' },
    { id: 'demo_board_fin_costmodel', projectId: PROJECTS.fin1, name: 'Cost Model Kanban' },
    { id: 'demo_board_fin_chargeback', projectId: PROJECTS.fin2, name: 'Chargeback Kanban' },
    { id: 'demo_board_fin_forecast', projectId: PROJECTS.fin3, name: 'Forecasting Kanban' },
    { id: 'demo_board_clin_intake', projectId: PROJECTS.clin1, name: 'Intake Kanban' },
    { id: 'demo_board_clin_sched', projectId: PROJECTS.clin2, name: 'Scheduling Kanban' },
    { id: 'demo_board_clin_billing', projectId: PROJECTS.clin3, name: 'Billing Kanban' },
  ];

  for (const b of EXTRA_BOARDS) {
    // eslint-disable-next-line no-await-in-loop
    await prisma.board.upsert({
      where: { id: b.id },
      update: {},
      create: {
        id: b.id,
        projectId: b.projectId,
        name: b.name,
        type: 'KANBAN',
        columns: { columns: ['Backlog', 'In Progress', 'Review', 'Done'] } as any,
      },
    });
  }

  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_1' },
    update: {},
    create: {
      id: 'demo_card_1',
      boardId: 'demo_board_ehr',
      title: 'Automate intake note template',
      description: 'Auto-populate key fields and reduce clicks.',
      status: 'IN_PROGRESS',
      columnId: 'In Progress',
      assigneeId: USERS.dev,
      tags: ['clinical'],
      position: 0,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 10)),
    },
  });
  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_2' },
    update: {},
    create: {
      id: 'demo_card_2',
      boardId: 'demo_board_ehr',
      title: 'Add smart phrases library',
      description: 'Central library with auditing.',
      status: 'TODO',
      columnId: 'Backlog',
      assigneeId: USERS.pm,
      tags: ['ehr'],
      position: 0,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 21)),
    },
  });

  // More tasks for other demo projects (so internal project views have list/timeline/board data)
  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_data_1' },
    update: {},
    create: {
      id: 'demo_card_data_1',
      boardId: 'demo_board_data',
      title: 'Define metrics glossary v1',
      description: 'Standardize definitions for KPIs used in exec dashboards.',
      status: 'IN_REVIEW',
      columnId: 'Review',
      assigneeId: USERS.rm,
      tags: ['data', 'governance'],
      position: 0,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 7)),
    },
  });
  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_data_2' },
    update: {},
    create: {
      id: 'demo_card_data_2',
      boardId: 'demo_board_data',
      title: 'ETL pipeline hardening',
      description: 'Add retries, backfills, and alerting for critical jobs.',
      status: 'IN_PROGRESS',
      columnId: 'In Progress',
      assigneeId: USERS.dev,
      tags: ['etl', 'reliability'],
      position: 1,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 14)),
    },
  });
  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_data_3' },
    update: {},
    create: {
      id: 'demo_card_data_3',
      boardId: 'demo_board_data',
      title: 'Backlog: add access audit logging',
      description: 'Log access to sensitive datasets and dashboards.',
      status: 'BACKLOG',
      columnId: 'Backlog',
      tags: ['security'],
      position: 0,
    },
  });

  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_portal_1' },
    update: {},
    create: {
      id: 'demo_card_portal_1',
      boardId: 'demo_board_portal',
      title: 'Improve signup conversion',
      description: 'Reduce friction in signup and verification flow.',
      status: 'IN_PROGRESS',
      columnId: 'In Progress',
      assigneeId: USERS.dev,
      tags: ['portal', 'ux'],
      position: 0,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 5)),
    },
  });
  await prisma.kanbanCard.upsert({
    where: { id: 'demo_card_portal_2' },
    update: {},
    create: {
      id: 'demo_card_portal_2',
      boardId: 'demo_board_portal',
      title: 'Portal message thread UX',
      description: 'Thread messages and add unread indicators.',
      status: 'TODO',
      columnId: 'Backlog',
      assigneeId: USERS.pm,
      tags: ['portal'],
      position: 0,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 18)),
    },
  });

  // Tasks for extra demo projects (so every new project has board data)
  await prisma.kanbanCard.createMany({
    skipDuplicates: true,
    data: [
      // Infra
      { id: 'demo_card_infra_iam_1', boardId: 'demo_board_infra_iam', title: 'Provisioning automation', description: 'Automate joiner/mover/leaver flows.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.eng3, tags: ['iam'], position: 0 },
      { id: 'demo_card_infra_iam_2', boardId: 'demo_board_infra_iam', title: 'Audit logging baseline', description: 'Centralize audit logs and retention policies.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.qa, tags: ['iam', 'audit'], position: 1 },

      { id: 'demo_card_infra_net_1', boardId: 'demo_board_infra_network', title: 'Segment clinic network', description: 'Define and implement segmentation for clinic sites.', status: 'IN_REVIEW', columnId: 'Review', assigneeId: USERS.eng2, tags: ['network'], position: 0 },
      { id: 'demo_card_infra_net_2', boardId: 'demo_board_infra_network', title: 'Policy templates', description: 'Reusable policy templates for environments.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.pm, tags: ['network'], position: 1 },

      { id: 'demo_card_infra_obs_1', boardId: 'demo_board_infra_obs', title: 'Golden dashboards', description: 'Build golden dashboards for critical services.', status: 'DONE', columnId: 'Done', assigneeId: USERS.data, tags: ['observability'], position: 0 },
      { id: 'demo_card_infra_obs_2', boardId: 'demo_board_infra_obs', title: 'Alert tuning', description: 'Reduce noisy alerts and add SLO-based paging.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.dev, tags: ['observability'], position: 1 },

      // Security
      { id: 'demo_card_sec_mfa_1', boardId: 'demo_board_sec_mfa', title: 'MFA rollout waves', description: 'Pilot, wave 1, wave 2 rollout plan.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.qa, tags: ['security'], position: 0 },
      { id: 'demo_card_sec_mfa_2', boardId: 'demo_board_sec_mfa', title: 'Comms + training', description: 'Training and comms package for end users.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.pm, tags: ['security'], position: 1 },

      { id: 'demo_card_sec_siem_1', boardId: 'demo_board_sec_siem', title: 'Add EDR telemetry', description: 'Ingest EDR signals and map to detections.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.eng2, tags: ['siem'], position: 0 },
      { id: 'demo_card_sec_siem_2', boardId: 'demo_board_sec_siem', title: 'Incident runbooks', description: 'Create runbooks for top detections.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.rm, tags: ['siem'], position: 1 },

      { id: 'demo_card_sec_pen_1', boardId: 'demo_board_sec_pentest', title: 'Scope top 5 apps', description: 'Confirm scope and owners for pen test.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.qa, tags: ['pentest'], position: 0 },
      { id: 'demo_card_sec_pen_2', boardId: 'demo_board_sec_pentest', title: 'Remediation tracker', description: 'Tracking sheet + weekly remediation review.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.pm, tags: ['pentest'], position: 1 },

      // Ops
      { id: 'demo_card_ops_inc_1', boardId: 'demo_board_ops_incident', title: 'Template refresh', description: 'Update incident templates and severity guides.', status: 'DONE', columnId: 'Done', assigneeId: USERS.rm, tags: ['ops'], position: 0 },
      { id: 'demo_card_ops_inc_2', boardId: 'demo_board_ops_incident', title: 'Postmortem cadence', description: 'Establish weekly PM review cadence.', status: 'DONE', columnId: 'Done', assigneeId: USERS.pm, tags: ['ops'], position: 1 },

      { id: 'demo_card_ops_ci_1', boardId: 'demo_board_ops_cicd', title: 'Flaky test cleanup', description: 'Reduce flakes for top suites.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.dev, tags: ['cicd'], position: 0 },
      { id: 'demo_card_ops_ci_2', boardId: 'demo_board_ops_cicd', title: 'Cache optimization', description: 'Speed up pipelines with caching.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.eng3, tags: ['cicd'], position: 1 },

      { id: 'demo_card_ops_kpi_1', boardId: 'demo_board_ops_kpi', title: 'Define KPI set', description: 'Agree on KPI definitions and owners.', status: 'IN_REVIEW', columnId: 'Review', assigneeId: USERS.data, tags: ['metrics'], position: 0 },
      { id: 'demo_card_ops_kpi_2', boardId: 'demo_board_ops_kpi', title: 'Dashboard v1', description: 'First version of KPI dashboard.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.data, tags: ['metrics'], position: 1 },

      // Finance
      { id: 'demo_card_fin_cm_1', boardId: 'demo_board_fin_costmodel', title: 'Cost taxonomy', description: 'Define cost taxonomy and rollups.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.fin, tags: ['finance'], position: 0 },
      { id: 'demo_card_fin_cm_2', boardId: 'demo_board_fin_costmodel', title: 'Allocation rules', description: 'Rules for allocating shared costs.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.fin, tags: ['finance'], position: 1 },

      { id: 'demo_card_fin_cb_1', boardId: 'demo_board_fin_chargeback', title: 'Chargeback report draft', description: 'Draft monthly chargeback report.', status: 'IN_REVIEW', columnId: 'Review', assigneeId: USERS.fin, tags: ['finance'], position: 0 },
      { id: 'demo_card_fin_cb_2', boardId: 'demo_board_fin_chargeback', title: 'Automation job', description: 'Automate monthly job and notifications.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.data, tags: ['finance'], position: 1 },

      { id: 'demo_card_fin_fc_1', boardId: 'demo_board_fin_forecast', title: 'Scenario inputs', description: 'Define scenario inputs for forecasting.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.fin, tags: ['finance'], position: 0 },
      { id: 'demo_card_fin_fc_2', boardId: 'demo_board_fin_forecast', title: 'Forecast model v1', description: 'Create initial forecasting model.', status: 'BACKLOG', columnId: 'Backlog', assigneeId: USERS.fin, tags: ['finance'], position: 1 },

      // Clinical
      { id: 'demo_card_clin_in_1', boardId: 'demo_board_clin_intake', title: 'Form UX pass', description: 'Design review + usability testing.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.design, tags: ['clinical'], position: 0 },
      { id: 'demo_card_clin_in_2', boardId: 'demo_board_clin_intake', title: 'Data validation', description: 'Validation rules and error states.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.dev, tags: ['clinical'], position: 1 },

      { id: 'demo_card_clin_sc_1', boardId: 'demo_board_clin_sched', title: 'Reminder automation', description: 'Add SMS/email reminders and opt-out.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.dev, tags: ['scheduling'], position: 0 },
      { id: 'demo_card_clin_sc_2', boardId: 'demo_board_clin_sched', title: 'Fill-rate metric', description: 'Track fill rate and cancellation reasons.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.data, tags: ['scheduling'], position: 1 },

      { id: 'demo_card_clin_bl_1', boardId: 'demo_board_clin_billing', title: 'Claim validation rules', description: 'Pre-submit validation checks.', status: 'IN_PROGRESS', columnId: 'In Progress', assigneeId: USERS.data, tags: ['billing'], position: 0 },
      { id: 'demo_card_clin_bl_2', boardId: 'demo_board_clin_billing', title: 'Denials dashboard', description: 'Dashboard of top denial reasons.', status: 'TODO', columnId: 'Backlog', assigneeId: USERS.data, tags: ['billing'], position: 1 },
    ] as any,
  });

  // RAID: risks/issues/assumptions/dependencies
  await prisma.risk.upsert({
    where: { id: 'demo_risk_1' },
    update: {},
    create: {
      id: 'demo_risk_1',
      projectId: PROJECTS.portal,
      title: 'Vendor API rate limits',
      description: 'Portal vendor has strict per-minute limits; may block peak traffic.',
      status: 'IN_WORK',
      probability: 'HIGH',
      impact: 'HIGH',
      riskScore: 16,
      mitigation: 'Cache, batch, and request vendor limit increase.',
      creatorId: USERS.pm,
      ownerId: USERS.rm,
    },
  });

  // Extra RAID data to make charts/drilldowns meaningful across statuses/due buckets.
  const raidNow = new Date();
  const inDaysUtc = (d: number) => new Date(Date.UTC(raidNow.getUTCFullYear(), raidNow.getUTCMonth(), raidNow.getUTCDate() + d));

  const risks = [
    {
      id: 'demo_risk_2',
      projectId: PROJECTS.ehr,
      title: 'Clinical workflow regression risk',
      description: 'Automation changes may introduce regressions for edge-case visit types.',
      status: 'SUBMITTED_FOR_APPROVAL',
      probability: 'MEDIUM',
      impact: 'VERY_HIGH',
      riskScore: 12,
      mitigation: 'Add regression test suite + staged rollout.',
      contingency: 'Rollback to previous workflow within 30 minutes.',
      creatorId: USERS.pm,
      ownerId: USERS.qa,
      dueDate: inDaysUtc(21),
    },
    {
      id: 'demo_risk_3',
      projectId: PROJECTS.data,
      title: 'Data quality drift',
      description: 'Upstream mapping changes could silently break downstream metrics.',
      status: 'IN_WORK',
      probability: 'HIGH',
      impact: 'HIGH',
      riskScore: 16,
      mitigation: 'Add dq monitors + alerts for key measures.',
      contingency: 'Freeze schema changes during rollout week.',
      creatorId: USERS.data,
      ownerId: USERS.data,
      dueDate: inDaysUtc(10),
    },
    {
      id: 'demo_risk_4',
      projectId: PROJECTS.portal,
      title: 'SMS deliverability degradation',
      description: 'Carrier filtering could degrade reminder deliverability rates.',
      status: 'APPROVED',
      probability: 'MEDIUM',
      impact: 'HIGH',
      riskScore: 9,
      mitigation: 'Provider registration + monitoring deliverability rates.',
      contingency: 'Fallback to email reminders for affected cohorts.',
      creatorId: USERS.pm,
      ownerId: USERS.rm,
      dueDate: inDaysUtc(35),
    },
  ];

  for (const r of risks as any[]) {
    await prisma.risk.upsert({ where: { id: r.id }, update: {}, create: r });
  }

  await prisma.issue.upsert({
    where: { id: 'demo_issue_1' },
    update: {},
    create: {
      id: 'demo_issue_1',
      projectId: PROJECTS.ehr,
      title: 'SSO intermittent login failures',
      description: 'Users intermittently see redirect loop.',
      status: 'IN_WORK',
      priority: 'HIGH',
      creatorId: USERS.dev,
      ownerId: USERS.dev,
      dueDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 14)),
    },
  });

  const issues = [
    {
      id: 'demo_issue_2',
      projectId: PROJECTS.portal,
      title: 'Reminder job intermittently failing',
      description: 'Cron job fails with transient network errors; some reminders missed.',
      status: 'NEW',
      priority: 'CRITICAL',
      creatorId: USERS.dev,
      ownerId: USERS.eng2,
      dueDate: inDaysUtc(3),
    },
    {
      id: 'demo_issue_3',
      projectId: PROJECTS.data,
      title: 'Dashboard latency spike (p95)',
      description: 'Recent release increased query latency; needs optimization.',
      status: 'IN_WORK',
      priority: 'HIGH',
      creatorId: USERS.data,
      ownerId: USERS.eng3,
      dueDate: inDaysUtc(14),
    },
    {
      id: 'demo_issue_4',
      projectId: PROJECTS.ehr,
      title: 'Template migration edge-case',
      description: 'Certain legacy templates fail to migrate due to missing fields.',
      status: 'CLOSED',
      priority: 'MEDIUM',
      creatorId: USERS.qa,
      ownerId: USERS.dev,
      dueDate: inDaysUtc(-4),
      resolvedDate: inDaysUtc(-2),
      resolution: 'Added default mappings and backfilled missing fields.',
    },
  ];

  for (const it of issues as any[]) {
    await prisma.issue.upsert({ where: { id: it.id }, update: {}, create: it });
  }

  // Ensure at least one OPEN overdue issue for the Overview widget
  await prisma.issue.upsert({
    where: { id: 'demo_issue_overdue_open' },
    update: {},
    create: {
      id: 'demo_issue_overdue_open',
      projectId: PROJECTS.portal,
      title: 'Overdue: Patient reminders backlog (missed sends)',
      description: 'Several reminder sends were missed due to retries being stuck. Needs immediate attention.',
      status: 'IN_WORK',
      priority: 'CRITICAL',
      creatorId: USERS.pm,
      ownerId: USERS.dev,
      dueDate: inDaysUtc(-7),
    },
  });

  // Seed fiscal financial entries so "burn over time" charts have meaningful data.
  // We create the last 8 quarters of funding + costs for a handful of projects.
  const fiscalNow = new Date();
  const quarterOf = (d: Date) => Math.floor(d.getUTCMonth() / 3) + 1;
  const yearOf = (d: Date) => d.getUTCFullYear();
  const midQuarterDate = (y: number, q: number) => new Date(Date.UTC(y, (q - 1) * 3 + 1, 15)); // middle month/day

  // Seed financial entries for ALL demo projects so actualCost is always derived from Financials (COST/EXPENSE),
  // never hardcoded on the Project record.
  const pick = Object.values(PROJECTS) as string[];

  // Build last 8 quarters (inclusive)
  const periods: Array<{ y: number; q: number }> = [];
  {
    const d = new Date(Date.UTC(fiscalNow.getUTCFullYear(), fiscalNow.getUTCMonth(), 1));
    let y = yearOf(d);
    let q = quarterOf(d);
    for (let i = 0; i < 8; i++) {
      periods.unshift({ y, q });
      q -= 1;
      if (q <= 0) {
        q = 4;
        y -= 1;
      }
    }
  }

  // Ensure we never keep legacy "Funding/Allocation" records around.
  await prisma.projectFinancial.deleteMany({
    where: {
      projectId: { in: pick },
      type: { in: ['FUNDING', 'ALLOCATION'] as any },
    },
  });

  // Burn model: seed COST/EXPENSE only, derived from each project's allocated budget (budgetedCost).
  const budgets = await prisma.project.findMany({
    where: { id: { in: pick } },
    select: { id: true, budgetedCost: true },
  });
  const budgetByProject = new Map<string, number>();
  (budgets || []).forEach((p) => budgetByProject.set(String(p.id), Number(p.budgetedCost || 0)));

  for (const { y, q } of periods) {
    for (const projectId of pick) {
      const base = `${projectId}_${y}Q${q}`;
      const date = midQuarterDate(y, q);
      const budget = Number(budgetByProject.get(String(projectId)) || 0);
      const perQuarter = budget > 0 ? budget / 8 : 0;

      // Cost/Expense (burn grows modestly over time)
      const idx = periods.findIndex((p) => p.y === y && p.q === q);
      const burnMultiplier = 0.55 + (idx / 18);
      const cost = Math.round(perQuarter * burnMultiplier);
      const expense = Math.round(perQuarter * (burnMultiplier * 0.15));

      await prisma.projectFinancial.upsert({
        where: { id: `demo_fin_${base}_cost` },
        update: { amount: cost, fiscalYear: y, fiscalQuarter: q, transactionDate: date },
        create: {
          id: `demo_fin_${base}_cost`,
          projectId,
          type: 'COST',
          amount: cost,
          currency: 'USD',
          category: 'Labor',
          description: `Labor costs (${y} Q${q})`,
          fiscalYear: y,
          fiscalQuarter: q,
          transactionDate: date,
        },
      });

      await prisma.projectFinancial.upsert({
        where: { id: `demo_fin_${base}_expense` },
        update: { amount: expense, fiscalYear: y, fiscalQuarter: q, transactionDate: date },
        create: {
          id: `demo_fin_${base}_expense`,
          projectId,
          type: 'EXPENSE',
          amount: expense,
          currency: 'USD',
          category: 'Vendors',
          description: `Vendor + tooling expenses (${y} Q${q})`,
          fiscalYear: y,
          fiscalQuarter: q,
          transactionDate: date,
        },
      });
    }
  }

  // Recompute Project financial rollups based strictly on Financials COST/EXPENSE rows.
  // Project "funding" is its allocated budget (budgetedCost).
  for (const projectId of pick) {
    const [proj, financials] = await Promise.all([
      prisma.project.findUnique({ where: { id: projectId }, select: { budgetedCost: true } }),
      prisma.projectFinancial.findMany({ where: { projectId } }),
    ]);
    const totalFunding = Number(proj?.budgetedCost || 0);
    const actualCost = (financials || [])
      .filter((f) => f.type === 'COST' || f.type === 'EXPENSE')
      .reduce((sum, f) => sum + Number(f.amount || 0), 0);
    const costBalance = totalFunding - actualCost;
    let budgetHealth = 'Healthy';
    if (totalFunding > 0) {
      const utilization = (actualCost / totalFunding) * 100;
      if (utilization > 100) budgetHealth = 'Over Budget';
      else if (utilization > 90) budgetHealth = 'Warning';
    }
    await prisma.project.update({
      where: { id: projectId },
      data: {
        totalFunding,
        actualCost,
        costBalance,
        budgetHealth,
      },
    });
  }

  // Seed at least one risk + issue per portfolio via their projects,
  // so Portfolio risk/issue rollups always show meaningful counts.
  const raidProjects: Array<{ key: string; projectId: string; ownerId: string; creatorId: string }> = [
    { key: 'core_ehr', projectId: PROJECTS.ehr, ownerId: USERS.qa, creatorId: USERS.pm },
    { key: 'core_data', projectId: PROJECTS.data, ownerId: USERS.data, creatorId: USERS.data },
    { key: 'growth_portal', projectId: PROJECTS.portal, ownerId: USERS.rm, creatorId: USERS.pm },
    { key: 'infra_iam', projectId: PROJECTS.infra1, ownerId: USERS.eng3, creatorId: USERS.pm },
    { key: 'infra_net', projectId: PROJECTS.infra2, ownerId: USERS.eng2, creatorId: USERS.pm },
    { key: 'security_mfa', projectId: PROJECTS.sec1, ownerId: USERS.qa, creatorId: USERS.pm },
    { key: 'security_siem', projectId: PROJECTS.sec2, ownerId: USERS.eng2, creatorId: USERS.pm },
    { key: 'ops_cicd', projectId: PROJECTS.ops2, ownerId: USERS.dev, creatorId: USERS.pm },
    { key: 'ops_kpi', projectId: PROJECTS.ops3, ownerId: USERS.data, creatorId: USERS.pm },
    { key: 'finance_chargeback', projectId: PROJECTS.fin2, ownerId: USERS.fin, creatorId: USERS.fin },
    { key: 'clinical_intake', projectId: PROJECTS.clin1, ownerId: USERS.design, creatorId: USERS.pm },
    { key: 'clinical_sched', projectId: PROJECTS.clin2, ownerId: USERS.dev, creatorId: USERS.pm },
    { key: 'clinical_billing', projectId: PROJECTS.clin3, ownerId: USERS.data, creatorId: USERS.fin },
  ];

  for (const p of raidProjects) {
    await prisma.risk.upsert({
      where: { id: `demo_risk_${p.key}` },
      update: {},
      create: {
        id: `demo_risk_${p.key}`,
        projectId: p.projectId,
        title: `Risk: ${p.key.replaceAll('_', ' ')}`,
        description: 'Seeded portfolio-level risk tied to a project for rollup metrics.',
        status: 'NEW',
        probability: 'MEDIUM',
        impact: 'HIGH',
        riskScore: 9,
        mitigation: 'Mitigate via staged rollout, monitoring, and clear owner assignment.',
        contingency: 'Rollback plan + comms + temporary workaround.',
        creatorId: p.creatorId,
        ownerId: p.ownerId,
        dueDate: inDaysUtc(21),
      },
    });

    await prisma.issue.upsert({
      where: { id: `demo_issue_${p.key}` },
      update: {},
      create: {
        id: `demo_issue_${p.key}`,
        projectId: p.projectId,
        title: `Issue: ${p.key.replaceAll('_', ' ')}`,
        description: 'Seeded issue tied to a project for rollup metrics and RAID charts.',
        status: 'IN_WORK',
        priority: 'MEDIUM',
        creatorId: p.creatorId,
        ownerId: p.ownerId,
        dueDate: inDaysUtc(10),
      },
    });
  }

  await prisma.assumption.upsert({
    where: { id: 'demo_assumption_1' },
    update: {},
    create: {
      id: 'demo_assumption_1',
      projectId: PROJECTS.data,
      title: 'PHI can remain in source systems',
      description: 'We will not replicate PHI into analytics datasets.',
      validated: false,
    },
  });

  const assumptions = [
    {
      id: 'demo_assumption_2',
      projectId: PROJECTS.portal,
      portfolioId: null,
      title: 'Patients will opt into SMS',
      description: 'Assume 60%+ opt-in for reminder success metrics.',
      validated: true,
      validationNotes: 'Pilot cohort showed 68% opt-in.',
    },
    {
      id: 'demo_assumption_3',
      projectId: null,
      portfolioId: PORTFOLIOS.core,
      title: 'Infra team can support CI/CD standardization',
      description: 'Assume platform team bandwidth is available for pipeline work.',
      validated: false,
      validationNotes: 'Pending staffing plan confirmation.',
    },
  ];

  for (const a of assumptions as any[]) {
    await prisma.assumption.upsert({ where: { id: a.id }, update: {}, create: a });
  }

  await prisma.dependency.upsert({
    where: { id: 'demo_dep_1' },
    update: {},
    create: {
      id: 'demo_dep_1',
      dependentProjectId: PROJECTS.portal,
      dependencyProjectId: PROJECTS.data,
      type: 'FINISH_TO_START',
      status: 'ACTIVE',
      description: 'Portal reporting depends on standardized metrics pipeline.',
      lagDays: 10,
    },
  });

  const deps = [
    {
      id: 'demo_dep_2',
      dependentProjectId: PROJECTS.ehr,
      dependencyProjectId: PROJECTS.data,
      type: 'FINISH_TO_START',
      status: 'ACTIVE',
      description: 'EHR automation analytics requires metric pipeline + identifiers.',
      lagDays: 7,
    },
    {
      id: 'demo_dep_3',
      dependentProjectId: PROJECTS.portal,
      dependencyProjectId: PROJECTS.ehr,
      type: 'RELATED',
      status: 'RESOLVED',
      description: 'Portal scheduling tied to new EHR scheduling endpoints.',
      lagDays: 0,
    },
  ];

  for (const d of deps as any[]) {
    await prisma.dependency.upsert({ where: { id: d.id }, update: {}, create: d });
  }

  // Requests / intake
  await prisma.request.upsert({
    where: { id: 'demo_request_1' },
    update: {},
    create: {
      id: 'demo_request_1',
      title: 'Add SMS appointment reminders',
      description: 'Improve attendance and reduce no-shows with SMS reminders and confirmations.',
      requestType: 'New Feature',
      status: 'SUBMITTED',
      priority: 'HIGH',
      ownerId: USERS.pm,
      creatorId: USERS.viewer,
      department: 'Operations',
      businessCase: 'Reduce no-shows by 3-5% and improve patient experience.',
      estimatedCost: 180000,
      estimatedDuration: 90,
      estimatedValue: 450000,
      roiImpact: 7,
      strategicAlignment: 8,
      complexity: 3,
      evaluationScore: 6.8,
      submittedDate: new Date(),
    },
  });

  const reqToday = new Date();
  const reqInDays = (n: number) => new Date(Date.UTC(reqToday.getUTCFullYear(), reqToday.getUTCMonth(), reqToday.getUTCDate() + n));

  const requests = [
    {
      id: 'demo_request_2',
      title: 'Improve portal performance (p95)',
      description: 'Reduce p95 page load time for patient portal views and messaging.',
      requestType: 'Enhancement',
      status: 'IN_EVALUATION',
      priority: 'HIGH',
      ownerId: USERS.pm,
      creatorId: USERS.viewer,
      department: 'Engineering',
      businessCase: 'Improves UX + reduces support tickets.',
      estimatedCost: 120000,
      estimatedDuration: 45,
      estimatedValue: 250000,
      roiImpact: 6,
      strategicAlignment: 7,
      complexity: 3,
      evaluationScore: 6.1,
      submittedDate: reqInDays(-12),
      reviewedDate: reqInDays(-10),
    },
    {
      id: 'demo_request_3',
      title: 'Add denial reasons dashboard',
      description: 'Operational dashboard for denials by payer and reason to reduce revenue leakage.',
      requestType: 'New Feature',
      status: 'APPROVED',
      priority: 'MEDIUM',
      ownerId: USERS.pm,
      creatorId: USERS.fin,
      department: 'Finance',
      businessCase: 'Targets top denial drivers; expected 1–2% revenue recovery.',
      estimatedCost: 90000,
      estimatedDuration: 60,
      estimatedValue: 380000,
      roiImpact: 8,
      strategicAlignment: 6,
      complexity: 2,
      evaluationScore: 7.2,
      submittedDate: reqInDays(-35),
      reviewedDate: reqInDays(-30),
      approvedDate: reqInDays(-28),
    },
    {
      id: 'demo_request_4',
      title: 'Automate intake note template',
      description: 'Automate intake note generation and structured data capture.',
      requestType: 'New Feature',
      status: 'SUBMITTED_FOR_APPROVAL',
      priority: 'HIGH',
      ownerId: USERS.pm,
      creatorId: USERS.rm,
      department: 'Operations',
      businessCase: 'Reduce clinician time and improve consistency.',
      estimatedCost: 210000,
      estimatedDuration: 120,
      estimatedValue: 520000,
      roiImpact: 9,
      strategicAlignment: 8,
      complexity: 4,
      evaluationScore: 7.9,
      submittedDate: reqInDays(-6),
    },
    {
      id: 'demo_request_5',
      title: 'Legacy report export (deprecated)',
      description: 'Restore legacy CSV export for a small internal cohort.',
      requestType: 'Bug Fix',
      status: 'REJECTED',
      priority: 'LOW',
      ownerId: USERS.pm,
      creatorId: USERS.viewer,
      department: 'Analytics',
      businessCase: 'Small cohort request; alternative exists.',
      estimatedCost: 15000,
      estimatedDuration: 14,
      estimatedValue: 10000,
      roiImpact: 1,
      strategicAlignment: 2,
      complexity: 1,
      evaluationScore: 1.8,
      submittedDate: reqInDays(-20),
      reviewedDate: reqInDays(-18),
      rejectionReason: 'Alternative export exists; prioritize higher ROI work.',
    },
    {
      id: 'demo_request_6',
      title: 'Draft: workforce planning report',
      description: 'Draft request for enhanced workforce planning reporting.',
      requestType: 'Enhancement',
      status: 'DRAFT',
      priority: 'MEDIUM',
      ownerId: USERS.pm,
      creatorId: USERS.pm,
      department: 'Operations',
      businessCase: 'Early exploration.',
      estimatedCost: 60000,
      estimatedDuration: 30,
      estimatedValue: 80000,
      roiImpact: 3,
      strategicAlignment: 4,
      complexity: 2,
      evaluationScore: 3.6,
    },
  ];

  for (const r of requests as any[]) {
    await prisma.request.upsert({ where: { id: r.id }, update: {}, create: r });
  }

  // OKRs
  await prisma.objective.upsert({
    where: { id: 'demo_obj_1' },
    update: {},
    create: {
      id: 'demo_obj_1',
      title: 'Increase patient self-service scheduling',
      description: 'Improve access to care via digital scheduling.',
      ownerId: USERS.pm,
      portfolioId: PORTFOLIOS.growth,
      strategyId: STRATEGIES.growth,
      status: 'ACTIVE',
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 31)),
      percentComplete: 35,
      unit: '%',
      targetValue: 20,
      currentValue: 7,
    },
  });

  await prisma.keyResult.upsert({
    where: { id: 'demo_kr_1' },
    update: {},
    create: {
      id: 'demo_kr_1',
      objectiveId: 'demo_obj_1',
      title: 'Increase % of appointments scheduled online',
      description: 'Measure monthly ratio of online scheduled appointments.',
      targetValue: 20,
      currentValue: 7,
      unit: '%',
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 2, 31)),
      percentComplete: 35,
    },
  });

  // More OKRs (portfolio + project level, plus nested objectives)
  const okrYear = new Date().getUTCFullYear();
  const q1Start = new Date(Date.UTC(okrYear, 0, 1));
  const q1End = new Date(Date.UTC(okrYear, 2, 31));
  const q2Start = new Date(Date.UTC(okrYear, 3, 1));
  const q2End = new Date(Date.UTC(okrYear, 5, 30));

  const objectiveIds = [
    'demo_obj_2',
    'demo_obj_3',
    'demo_obj_4',
    'demo_obj_5',
    'demo_obj_6',
  ];

  await prisma.objective.upsert({
    where: { id: objectiveIds[0] },
    update: {},
    create: {
      id: objectiveIds[0],
      title: 'Reduce clinician documentation time',
      description: 'Automate common workflows to save time per visit.',
      ownerId: USERS.pm,
      portfolioId: PORTFOLIOS.core,
      projectId: PROJECTS.ehr,
      strategyId: STRATEGIES.modernize,
      status: 'ON_TRACK',
      startDate: q1Start,
      endDate: q1End,
      percentComplete: 48,
      unit: 'min',
      targetValue: 5,
      currentValue: 2.4,
      priority: 2,
    },
  });
  await prisma.objective.upsert({
    where: { id: objectiveIds[1] },
    update: {},
    create: {
      id: objectiveIds[1],
      title: 'Improve reliability of analytics pipeline',
      description: 'Raise success rate and reduce latency for key dashboards.',
      ownerId: USERS.data,
      portfolioId: PORTFOLIOS.core,
      projectId: PROJECTS.data,
      strategyId: STRATEGIES.modernize,
      status: 'AT_RISK',
      startDate: q1Start,
      endDate: q1End,
      percentComplete: 32,
      unit: '%',
      targetValue: 99.5,
      currentValue: 97.2,
      priority: 1,
    },
  });
  await prisma.objective.upsert({
    where: { id: objectiveIds[2] },
    update: {},
    create: {
      id: objectiveIds[2],
      title: 'Increase portal engagement',
      description: 'Drive adoption of messaging and scheduling features.',
      ownerId: USERS.design,
      portfolioId: PORTFOLIOS.growth,
      projectId: PROJECTS.portal,
      strategyId: STRATEGIES.growth,
      status: 'ACTIVE',
      startDate: q2Start,
      endDate: q2End,
      percentComplete: 18,
      unit: '%',
      targetValue: 15,
      currentValue: 3,
      priority: 2,
    },
  });
  // Parent objective (portfolio level) with children objectives
  await prisma.objective.upsert({
    where: { id: objectiveIds[3] },
    update: {},
    create: {
      id: objectiveIds[3],
      title: 'Modernize core platforms (Q1)',
      description: 'Reduce operational risk and improve delivery speed.',
      ownerId: USERS.admin,
      portfolioId: PORTFOLIOS.core,
      strategyId: STRATEGIES.modernize,
      status: 'ON_TRACK',
      startDate: q1Start,
      endDate: q1End,
      percentComplete: 41,
      unit: '%',
      targetValue: 100,
      currentValue: 41,
      priority: 3,
    },
  });
  await prisma.objective.upsert({
    where: { id: objectiveIds[4] },
    update: {},
    create: {
      id: objectiveIds[4],
      title: 'Ship platform foundations for delivery teams',
      description: 'Standardize CI/CD, observability, and environments.',
      ownerId: USERS.eng3,
      portfolioId: PORTFOLIOS.core,
      projectId: PROJECTS.data,
      strategyId: STRATEGIES.modernize,
      parentId: objectiveIds[3],
      status: 'ON_TRACK',
      startDate: q1Start,
      endDate: q1End,
      percentComplete: 55,
      unit: '%',
      targetValue: 100,
      currentValue: 55,
      priority: 2,
    },
  });

  const keyResults: Array<{ id: string; objectiveId: string; title: string; target: number; current: number; unit: string; start: Date; end: Date }> = [
    { id: 'demo_kr_2', objectiveId: objectiveIds[0], title: 'Reduce avg minutes per note', target: 5, current: 2.4, unit: 'min', start: q1Start, end: q1End },
    { id: 'demo_kr_3', objectiveId: objectiveIds[0], title: 'Automate top 3 workflows', target: 3, current: 1, unit: 'count', start: q1Start, end: q1End },
    { id: 'demo_kr_4', objectiveId: objectiveIds[1], title: 'Increase pipeline success rate', target: 99.5, current: 97.2, unit: '%', start: q1Start, end: q1End },
    { id: 'demo_kr_5', objectiveId: objectiveIds[1], title: 'Reduce dashboard latency (p95)', target: 10, current: 18, unit: 'sec', start: q1Start, end: q1End },
    { id: 'demo_kr_6', objectiveId: objectiveIds[2], title: 'Increase weekly active portal users', target: 15, current: 3, unit: '%', start: q2Start, end: q2End },
    { id: 'demo_kr_7', objectiveId: objectiveIds[2], title: 'Increase completed self-scheduling', target: 20, current: 6, unit: '%', start: q2Start, end: q2End },
    { id: 'demo_kr_8', objectiveId: objectiveIds[3], title: 'Complete platform modernization milestones', target: 10, current: 4, unit: 'count', start: q1Start, end: q1End },
    { id: 'demo_kr_9', objectiveId: objectiveIds[4], title: 'Adopt standardized CI/CD across teams', target: 4, current: 2, unit: 'teams', start: q1Start, end: q1End },
  ];
  for (const kr of keyResults) {
    await prisma.keyResult.upsert({
      where: { id: kr.id },
      update: {},
      create: {
        id: kr.id,
        objectiveId: kr.objectiveId,
        title: kr.title,
        targetValue: kr.target,
        currentValue: kr.current,
        unit: kr.unit,
        startDate: kr.start,
        endDate: kr.end,
        percentComplete: kr.target > 0 ? Math.round((Math.min(kr.current, kr.target) / kr.target) * 100) : 0,
      },
    });
  }

  // Roadmaps
  await prisma.roadmap.upsert({
    where: { id: 'demo_roadmap_growth' },
    update: {},
    create: {
      id: 'demo_roadmap_growth',
      name: 'Growth Roadmap',
      description: 'High-level delivery plan for growth initiatives.',
      portfolioId: PORTFOLIOS.growth,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
      viewType: 'quarters',
    },
  });

  await prisma.roadmapItem.upsert({
    where: { id: 'demo_roadmap_item_1' },
    update: {},
    create: {
      id: 'demo_roadmap_item_1',
      roadmapId: 'demo_roadmap_growth',
      projectId: PROJECTS.portal,
      title: 'Portal improvements phase 1',
      description: 'Scheduling + onboarding improvements.',
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 15)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 3, 30)),
      status: 'IN_PROGRESS',
      lane: 'Digital',
      color: '#7c3aed',
    },
  });

  // More roadmaps + items (multiple lanes + near-term items for the "Upcoming milestones" table)
  await prisma.roadmap.upsert({
    where: { id: 'demo_roadmap_core' },
    update: {},
    create: {
      id: 'demo_roadmap_core',
      name: 'Core Platforms Roadmap',
      description: 'Delivery plan for core platform initiatives.',
      portfolioId: PORTFOLIOS.core,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
      endDate: new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31)),
      viewType: 'timeline',
    },
  });

  const today = new Date();
  const inDays = (n: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + n));
  const roadmapItems = [
    { id: 'demo_roadmap_item_2', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.ehr, title: 'EHR automation phase 2', lane: 'Clinical', status: 'PLANNED', color: '#2563eb', start: inDays(-15), end: inDays(45) },
    { id: 'demo_roadmap_item_3', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'Metrics foundation rollout', lane: 'Data', status: 'IN_PROGRESS', color: '#059669', start: inDays(-30), end: inDays(20) },
    { id: 'demo_roadmap_item_4', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'SMS reminders pilot', lane: 'Digital', status: 'PLANNED', color: '#7c3aed', start: inDays(5), end: inDays(35) },
    { id: 'demo_roadmap_item_5', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Onboarding improvements', lane: 'Digital', status: 'PLANNED', color: '#f59e0b', start: inDays(10), end: inDays(60) },
  ];
  for (const it of roadmapItems) {
    await prisma.roadmapItem.upsert({
      where: { id: it.id },
      update: {},
      create: {
        id: it.id,
        roadmapId: it.roadmapId,
        projectId: it.projectId,
        title: it.title,
        description: `Seeded item for ${it.title}`,
        startDate: it.start,
        endDate: it.end,
        lane: it.lane,
        status: it.status,
        color: it.color,
      },
    });
  }

  // EVEN MORE roadmap data: lots of items across 2026–2027 so the timeline feels real.
  await prisma.roadmap.upsert({
    where: { id: 'demo_roadmap_growth_2027' },
    update: {},
    create: {
      id: 'demo_roadmap_growth_2027',
      name: 'Growth Roadmap (2027)',
      description: 'Next-year roadmap for growth initiatives.',
      portfolioId: PORTFOLIOS.growth,
      startDate: new Date(Date.UTC(2027, 0, 1)),
      endDate: new Date(Date.UTC(2027, 11, 31)),
      viewType: 'quarters',
    },
  });
  await prisma.roadmap.upsert({
    where: { id: 'demo_roadmap_core_2027' },
    update: {},
    create: {
      id: 'demo_roadmap_core_2027',
      name: 'Core Platforms Roadmap (2027)',
      description: 'Next-year roadmap for core modernization.',
      portfolioId: PORTFOLIOS.core,
      startDate: new Date(Date.UTC(2027, 0, 1)),
      endDate: new Date(Date.UTC(2027, 11, 31)),
      viewType: 'quarters',
    },
  });

  const mkDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
  const manyItems: Array<{
    id: string;
    roadmapId: string;
    projectId?: string;
    title: string;
    lane: string;
    status: string;
    color: string;
    start: Date;
    end: Date;
  }> = [];

  // 2026 growth: digital lane packed with parallel workstreams
  manyItems.push(
    { id: 'demo_rm26_g_01', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Self-scheduling revamp', lane: 'Digital', status: 'IN_PROGRESS', color: '#7c3aed', start: mkDate(2026, 0, 10), end: mkDate(2026, 2, 20) },
    { id: 'demo_rm26_g_02', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'SMS reminders rollout', lane: 'Digital', status: 'PLANNED', color: '#f59e0b', start: mkDate(2026, 1, 5), end: mkDate(2026, 3, 15) },
    { id: 'demo_rm26_g_03', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Portal performance improvements', lane: 'Digital', status: 'PLANNED', color: '#2563eb', start: mkDate(2026, 2, 1), end: mkDate(2026, 4, 30) },
    { id: 'demo_rm26_g_04', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Messaging + triage', lane: 'Digital', status: 'PLANNED', color: '#10b981', start: mkDate(2026, 3, 15), end: mkDate(2026, 6, 15) },
    { id: 'demo_rm26_g_05', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Onboarding improvements', lane: 'Digital', status: 'PLANNED', color: '#8b5cf6', start: mkDate(2026, 4, 1), end: mkDate(2026, 6, 30) },
    { id: 'demo_rm26_g_06', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Telehealth nudges', lane: 'Digital', status: 'PLANNED', color: '#ef4444', start: mkDate(2026, 6, 1), end: mkDate(2026, 8, 15) },
    { id: 'demo_rm26_g_07', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Payment UX refresh', lane: 'Digital', status: 'PLANNED', color: '#06b6d4', start: mkDate(2026, 7, 1), end: mkDate(2026, 9, 10) },
    { id: 'demo_rm26_g_08', roadmapId: 'demo_roadmap_growth', projectId: PROJECTS.portal, title: 'Review + ratings loop', lane: 'Digital', status: 'PLANNED', color: '#a855f7', start: mkDate(2026, 8, 15), end: mkDate(2026, 10, 20) }
  );

  // 2026 core: multiple lanes (Clinical/Data/Platform)
  manyItems.push(
    { id: 'demo_rm26_c_01', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.ehr, title: 'EHR automation phase 2', lane: 'Clinical', status: 'IN_PROGRESS', color: '#2563eb', start: mkDate(2026, 0, 5), end: mkDate(2026, 3, 30) },
    { id: 'demo_rm26_c_02', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.ehr, title: 'Documentation templates', lane: 'Clinical', status: 'PLANNED', color: '#f59e0b', start: mkDate(2026, 2, 10), end: mkDate(2026, 5, 15) },
    { id: 'demo_rm26_c_03', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'Metrics foundation rollout', lane: 'Data', status: 'IN_PROGRESS', color: '#059669', start: mkDate(2026, 0, 20), end: mkDate(2026, 2, 25) },
    { id: 'demo_rm26_c_04', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'Analytics semantic layer', lane: 'Data', status: 'PLANNED', color: '#10b981', start: mkDate(2026, 2, 15), end: mkDate(2026, 5, 30) },
    { id: 'demo_rm26_c_05', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'Data quality monitoring', lane: 'Data', status: 'PLANNED', color: '#06b6d4', start: mkDate(2026, 4, 10), end: mkDate(2026, 7, 10) },
    { id: 'demo_rm26_c_06', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'Observability baseline', lane: 'Platform', status: 'PLANNED', color: '#8b5cf6', start: mkDate(2026, 1, 1), end: mkDate(2026, 3, 1) },
    { id: 'demo_rm26_c_07', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'CI/CD standardization', lane: 'Platform', status: 'PLANNED', color: '#a855f7', start: mkDate(2026, 3, 1), end: mkDate(2026, 5, 20) },
    { id: 'demo_rm26_c_08', roadmapId: 'demo_roadmap_core', projectId: PROJECTS.data, title: 'Security hardening', lane: 'Platform', status: 'PLANNED', color: '#ef4444', start: mkDate(2026, 5, 1), end: mkDate(2026, 7, 30) }
  );

  // 2027 items to ensure horizontal scrolling feels meaningful
  const mkQ = (y: number, q: 1 | 2 | 3 | 4) => {
    const m = (q - 1) * 3;
    return { start: mkDate(y, m, 1), end: mkDate(y, m + 2, 28) };
  };
  const qItems = [
    { q: 1 as const, lane: 'Digital', title: 'Personalization', color: '#7c3aed' },
    { q: 2 as const, lane: 'Digital', title: 'Scheduling intelligence', color: '#2563eb' },
    { q: 3 as const, lane: 'Growth', title: 'Referral pipeline', color: '#10b981' },
    { q: 4 as const, lane: 'Growth', title: 'Retention experiments', color: '#f59e0b' },
  ];
  qItems.forEach((x, idx) => {
    const d = mkQ(2027, x.q);
    manyItems.push({
      id: `demo_rm27_g_${idx + 1}`.padEnd(12, '_'),
      roadmapId: 'demo_roadmap_growth_2027',
      projectId: PROJECTS.portal,
      title: x.title,
      lane: x.lane,
      status: 'PLANNED',
      color: x.color,
      start: d.start,
      end: d.end,
    });
  });
  const qItemsCore = [
    { q: 1 as const, lane: 'Clinical', title: 'EHR workflow automation', color: '#2563eb' },
    { q: 2 as const, lane: 'Data', title: 'Metric standardization', color: '#059669' },
    { q: 3 as const, lane: 'Platform', title: 'Infra modernization', color: '#8b5cf6' },
    { q: 4 as const, lane: 'Platform', title: 'Cost optimization', color: '#ef4444' },
  ];
  qItemsCore.forEach((x, idx) => {
    const d = mkQ(2027, x.q);
    manyItems.push({
      id: `demo_rm27_c_${idx + 1}`.padEnd(12, '_'),
      roadmapId: 'demo_roadmap_core_2027',
      projectId: PROJECTS.data,
      title: x.title,
      lane: x.lane,
      status: 'PLANNED',
      color: x.color,
      start: d.start,
      end: d.end,
    });
  });

  for (const it of manyItems) {
    await prisma.roadmapItem.upsert({
      where: { id: it.id },
      update: {},
      create: {
        id: it.id,
        roadmapId: it.roadmapId,
        projectId: it.projectId,
        title: it.title,
        description: `Seeded item for ${it.title}`,
        startDate: it.start,
        endDate: it.end,
        lane: it.lane,
        status: it.status,
        color: it.color,
      },
    });
  }

  // Discussions
  await prisma.discussion.upsert({
    where: { id: 'demo_disc_1' },
    update: {},
    create: {
      id: 'demo_disc_1',
      title: 'Portal risk review',
      projectId: PROJECTS.portal,
      entityType: 'project',
      entityId: PROJECTS.portal,
      creatorId: USERS.pm,
      isPinned: true,
    },
  });

  await prisma.discussionPost.upsert({
    where: { id: 'demo_post_1' },
    update: {},
    create: {
      id: 'demo_post_1',
      discussionId: 'demo_disc_1',
      userId: USERS.pm,
      content: 'Let’s review top risks and mitigation owners this week.',
    },
  });

  // Templates
  await prisma.projectTemplate.upsert({
    where: { id: 'demo_template_project' },
    update: {},
    create: {
      id: 'demo_template_project',
      name: 'Standard Project Template',
      description: 'Baseline structure for a typical delivery project.',
      type: 'PROJECT',
      category: 'Delivery',
      includeNotes: true,
      includePermissions: true,
      includeMilestones: true,
      includeResources: true,
      includeTasks: true,
      includeResourcePlanning: true,
      includeFiles: true,
      includeStaffingRequests: true,
      isActive: true,
      createdBy: USERS.admin,
      templateData: {
        version: 1,
        tags: ['template', 'delivery'],
        permissions: {
          members: [
            { userId: USERS.pm, role: 'lead' },
            { userId: USERS.dev, role: 'member' },
            { userId: USERS.viewer, role: 'viewer' },
          ],
        },
        board: {
          name: 'Delivery Board',
          columns: ['Backlog', 'In Progress', 'Review', 'Done'],
        },
        milestones: [
          { name: 'Kickoff', offsetDays: 7, status: 'NOT_STARTED' },
          { name: 'Build complete', offsetDays: 30, status: 'NOT_STARTED' },
          { name: 'Launch', offsetDays: 60, status: 'NOT_STARTED' },
        ],
        cards: [
          { title: 'Kickoff + stakeholder alignment', columnId: 'Backlog', dueInDays: 7, tags: ['planning'] },
          { title: 'Requirements & scope', columnId: 'In Progress', dueInDays: 14, tags: ['analysis'] },
          { title: 'Build + testing', columnId: 'Review', dueInDays: 30, tags: ['delivery'] },
          { title: 'Go-live checklist', columnId: 'Done', dueInDays: 45, tags: ['release'] },
        ],
        notes: [
          'Template kickoff checklist:\n- Confirm stakeholders\n- Confirm success metrics\n- Confirm delivery milestones',
          'Definition of Done:\n- UAT complete\n- Runbook complete\n- Support handoff done',
        ],
        files: [
          { name: 'Project charter.docx', type: 'document' },
          { name: 'Requirements.xlsx', type: 'spreadsheet' },
          { name: 'Release checklist.md', type: 'markdown' },
        ],
        resources: {
          assignments: [
            { userId: USERS.dev, role: 'Engineer', hoursAllocated: 80, status: 'ASSIGNED', startOffsetDays: 0, endOffsetDays: 30 },
            { userId: USERS.pm, role: 'PM', hoursAllocated: 20, status: 'PLANNED', startOffsetDays: 0, endOffsetDays: 60 },
          ],
        },
        staffingRequests: [
          {
            title: 'Staffing: QA support (2 weeks)',
            description: 'Need QA coverage for test window.',
            priority: 'MEDIUM',
            department: 'Engineering',
            headcount: 1,
            roles: ['QA'],
          },
        ],
      } as any,
    },
  });

  // More templates so the Templates page (stats + charts + drilldowns) feels real.
  const moreTemplates: Array<{
    id: string;
    name: string;
    description: string;
    type: any;
    category: string;
    isActive: boolean;
    flags: Partial<{
      includeNotes: boolean;
      includePermissions: boolean;
      includeMilestones: boolean;
      includeResources: boolean;
      includeTasks: boolean;
      includeResourcePlanning: boolean;
      includeFiles: boolean;
      includeStaffingRequests: boolean;
    }>;
  }> = [
    {
      id: 'demo_template_pmo_weekly_status',
      name: 'PMO — Weekly status report',
      description: 'Status update structure for weekly reporting (exec-friendly).',
      type: 'PMO',
      category: 'Reporting',
      isActive: true,
      flags: { includeNotes: true, includeMilestones: true },
    },
    {
      id: 'demo_template_org_onboarding',
      name: 'Org — New hire onboarding',
      description: 'Standard onboarding checklist + resources.',
      type: 'ORGANIZATIONAL',
      category: 'People Ops',
      isActive: true,
      flags: { includeTasks: true, includeFiles: true },
    },
    {
      id: 'demo_template_training_runbook',
      name: 'Training — Runbook + workshop',
      description: 'Template for training rollout and supporting runbook docs.',
      type: 'TRAINING',
      category: 'Enablement',
      isActive: true,
      flags: { includeFiles: true, includeNotes: true },
    },
    {
      id: 'demo_template_psa_sow',
      name: 'PSA — Statement of work',
      description: 'External delivery template (SOW + milestones).',
      type: 'PSA',
      category: 'Delivery',
      isActive: true,
      flags: { includeMilestones: true, includeResources: true, includeStaffingRequests: true },
    },
    {
      id: 'demo_template_project_lightweight',
      name: 'Project — Lightweight delivery',
      description: 'Small initiative template with minimal overhead.',
      type: 'PROJECT',
      category: 'Delivery',
      isActive: true,
      flags: { includeMilestones: true, includeTasks: true },
    },
    {
      id: 'demo_template_project_deprecated_legacy',
      name: 'Project — Legacy template (deprecated)',
      description: 'Old template kept for reference only.',
      type: 'PROJECT',
      category: 'Legacy',
      isActive: false,
      flags: { includeTasks: true, includeNotes: true },
    },
    {
      id: 'demo_template_pmo_intake_scoring',
      name: 'PMO — Intake scoring rubric',
      description: 'Rubric template for request evaluation and scoring notes.',
      type: 'PMO',
      category: 'Intake',
      isActive: true,
      flags: { includeNotes: true, includePermissions: true },
    },
    {
      id: 'demo_template_org_raci',
      name: 'Org — RACI matrix',
      description: 'Roles & responsibilities template.',
      type: 'ORGANIZATIONAL',
      category: 'Governance',
      isActive: true,
      flags: { includeNotes: true },
    },
  ];

  for (const t of moreTemplates) {
    await prisma.projectTemplate.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        name: t.name,
        description: t.description,
        type: t.type,
        category: t.category,
        isActive: t.isActive,
        createdBy: 'seed',
        includeNotes: !!t.flags.includeNotes,
        includePermissions: !!t.flags.includePermissions,
        includeMilestones: !!t.flags.includeMilestones,
        includeResources: !!t.flags.includeResources,
        includeTasks: !!t.flags.includeTasks,
        includeResourcePlanning: !!t.flags.includeResourcePlanning,
        includeFiles: !!t.flags.includeFiles,
        includeStaffingRequests: !!t.flags.includeStaffingRequests,
        templateData: {
          seeded: true,
          version: 1,
          features: t.flags,
        } as any,
      },
    });
  }

  // Notifications
  await prisma.notification.upsert({
    where: { id: 'demo_notif_1' },
    update: {},
    create: {
      id: 'demo_notif_1',
      userId: USERS.pm,
      type: 'APPROVAL_NEEDED',
      priority: 'HIGH',
      title: 'Request needs review',
      message: 'A new intake request is awaiting evaluation.',
      entityType: 'request',
      entityId: 'demo_request_1',
      actionUrl: '/requests',
      isRead: false,
    },
  });

  // Resources / assignments + capacity plan (current month)
  await prisma.resourceAssignment.upsert({
    where: { id: 'demo_assign_1' },
    update: {},
    create: {
      id: 'demo_assign_1',
      userId: USERS.dev,
      projectId: PROJECTS.ehr,
      role: 'Engineer',
      hoursAllocated: 120,
      startDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)),
      status: 'ASSIGNED',
      notes: 'Primary engineer',
    },
  });

  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  await prisma.capacityPlan.upsert({
    where: { userId_month: { userId: USERS.dev, month } },
    update: { totalCapacity: 160, allocated: 120, available: 40, approved: 120 },
    create: {
      userId: USERS.dev,
      month,
      totalCapacity: 160,
      allocated: 120,
      available: 40,
      approved: 120,
      metadata: { source: 'seed' } as any,
    },
  });

  // More assignments + capacity plans across multiple months/users
  const people = [
    { id: USERS.dev, dept: 'Engineering', cap: 160 },
    { id: USERS.eng2, dept: 'Engineering', cap: 160 },
    { id: USERS.eng3, dept: 'Engineering', cap: 160 },
    { id: USERS.qa, dept: 'Engineering', cap: 160 },
    { id: USERS.design, dept: 'Design', cap: 140 },
    { id: USERS.data, dept: 'Analytics', cap: 150 },
  ];
  const projIds = [PROJECTS.ehr, PROJECTS.data, PROJECTS.portal];

  const monthStartUtc = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const addMonths = (d: Date, m: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1));
  const baseMonth = monthStartUtc(new Date());

  // Create assignments (idempotent deterministic IDs)
  const assigns: Array<{ id: string; userId: string; projectId: string; role: string; hours: number; start: Date; end: Date | null; status: any }> = [
    { id: 'demo_assign_2', userId: USERS.eng2, projectId: PROJECTS.ehr, role: 'Engineer', hours: 80, start: addMonths(baseMonth, 0), end: null, status: 'ASSIGNED' },
    { id: 'demo_assign_3', userId: USERS.eng3, projectId: PROJECTS.data, role: 'Tech Lead', hours: 60, start: addMonths(baseMonth, -1), end: null, status: 'ASSIGNED' },
    { id: 'demo_assign_4', userId: USERS.qa, projectId: PROJECTS.portal, role: 'QA', hours: 40, start: addMonths(baseMonth, 0), end: null, status: 'PLANNED' },
    { id: 'demo_assign_5', userId: USERS.design, projectId: PROJECTS.portal, role: 'Designer', hours: 30, start: addMonths(baseMonth, 0), end: null, status: 'ASSIGNED' },
    { id: 'demo_assign_6', userId: USERS.data, projectId: PROJECTS.data, role: 'Analyst', hours: 50, start: addMonths(baseMonth, 0), end: null, status: 'ASSIGNED' },
  ];
  for (const a of assigns) {
    await prisma.resourceAssignment.upsert({
      where: { id: a.id },
      update: {},
      create: {
        id: a.id,
        userId: a.userId,
        projectId: a.projectId,
        role: a.role,
        hoursAllocated: a.hours,
        startDate: a.start,
        endDate: a.end,
        status: a.status,
        notes: 'Seeded assignment',
      },
    });
  }

  // Capacity plans for last 6 months and next 2 months for each person
  // This covers: -6, -5, -4, -3, -2, -1, 0 (current), +1, +2
  for (let mi = -6; mi <= 2; mi++) {
    const m = addMonths(baseMonth, mi);
    for (const p of people) {
      // Intentionally allow over-allocation in some months so the Capacity page demonstrates
      // utilization > 100% and "Overallocated" counts/top list.
      // For future months (mi > 0), use more conservative allocation
      const allocatedRaw =
        mi === 0 && (p.id === USERS.eng2 || p.id === USERS.eng3)
          ? p.cap * 1.2
          : mi > 0
            ? p.cap * 0.9 // Future months: 90% allocated
            : mi % 4 === 0
              ? p.cap * 0.85
              : mi % 4 === 1
                ? p.cap * 1.25
                : mi % 4 === 2
                  ? p.cap * 0.65
                  : p.cap * 1.05;
      const allocated = Math.max(0, Math.round(allocatedRaw));
      const available = Math.max(0, p.cap - allocated);
      await prisma.capacityPlan.upsert({
        where: { userId_month: { userId: p.id, month: m } },
        update: { department: p.dept, totalCapacity: p.cap, allocated, available, approved: allocated },
        create: {
          userId: p.id,
          department: p.dept,
          month: m,
          totalCapacity: p.cap,
          allocated,
          available,
          approved: allocated,
          metadata: { source: 'seed', monthIndex: mi } as any,
        },
      });
    }
  }

  // Additional Discussion/Notes for projects to showcase the new notes UI
  const projectNotes = [
    {
      projectId: PROJECTS.portal,
      title: '1/11 Meeting Notes',
      content: 'Discussed portal improvements:\n- User feedback on scheduling flow\n- Performance optimizations needed\n- Next sprint planning',
      authorId: USERS.pm,
      isPinned: true,
    },
    {
      projectId: PROJECTS.portal,
      title: 'Sprint Retrospective - Week 2',
      content: 'What went well:\n- Completed authentication improvements\n- Team velocity increased\n\nAreas for improvement:\n- Need better test coverage\n- Documentation updates needed',
      authorId: USERS.dev,
      isPinned: false,
    },
    {
      projectId: PROJECTS.ehr,
      title: 'Stakeholder Review - 1/15',
      content: 'Reviewed EHR automation progress:\n- Phase 1 complete\n- Phase 2 kickoff scheduled\n- Budget approved for Q2',
      authorId: USERS.pm,
      isPinned: true,
    },
    {
      projectId: PROJECTS.data,
      title: 'Data Pipeline Architecture Review',
      content: 'Architecture decisions:\n- Using Kafka for event streaming\n- Redshift for analytics\n- Airflow for orchestration\n\nTimeline: 6 weeks',
      authorId: USERS.data,
      isPinned: false,
    },
  ];

  for (const note of projectNotes) {
    // Check if discussion already exists to avoid unique constraint violations
    const existing = await prisma.discussion.findUnique({
      where: {
        entityType_entityId_title: {
          entityType: 'project',
          entityId: note.projectId,
          title: note.title,
        },
      },
    });

    let discussion;
    if (existing) {
      // Update existing discussion
      discussion = await prisma.discussion.update({
        where: { id: existing.id },
        data: { isPinned: note.isPinned },
      });
    } else {
      // Create new discussion
      discussion = await prisma.discussion.create({
        data: {
          title: note.title,
          projectId: note.projectId,
          entityType: 'project',
          entityId: note.projectId,
          creatorId: note.authorId,
          isPinned: note.isPinned,
        },
      });
      // Create post for new discussion
      await prisma.discussionPost.create({
        data: {
          discussionId: discussion.id,
          userId: note.authorId,
          content: note.content,
        },
      });
    }
  }

  // Timesheets (last 7 days)
  const tsUsers: Array<{ userId: string; projectId: string | null; billable: boolean }> = [
    { userId: USERS.dev, projectId: PROJECTS.ehr, billable: true },
    { userId: USERS.eng2, projectId: PROJECTS.portal, billable: true },
    { userId: USERS.eng3, projectId: PROJECTS.data, billable: true },
    { userId: USERS.qa, projectId: PROJECTS.portal, billable: true },
    { userId: USERS.design, projectId: PROJECTS.portal, billable: false },
    { userId: USERS.data, projectId: PROJECTS.data, billable: true },
  ];

  for (let day = 1; day <= 30; day++) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day));
    for (let ui = 0; ui < tsUsers.length; ui++) {
      // Keep volume reasonable but still rich enough for charts + status drilldowns.
      if (ui >= 4 && day % 2 === 1) continue;

      const u = tsUsers[ui];
      const status = day <= 5 ? 'APPROVED' : day <= 10 ? 'SUBMITTED' : day <= 12 ? 'REJECTED' : 'DRAFT';
      const hours = ui === 4 ? (day % 3 === 0 ? 4 : 3.5) : day % 2 === 0 ? 6.5 : 7.75;

      await prisma.timesheetEntry.upsert({
        where: { id: `demo_ts_${ui}_${day}` },
        update: {},
        create: {
          id: `demo_ts_${ui}_${day}`,
          userId: u.userId,
          projectId: u.projectId,
          date,
          hours,
          billable: u.billable,
          status,
          description: `Seeded work log (${status.toLowerCase()})`,
          approvedBy: status === 'APPROVED' || status === 'REJECTED' ? USERS.pm : undefined,
          approvedAt: status === 'APPROVED' || status === 'REJECTED' ? new Date() : undefined,
        },
      });
    }
  }

  // NOTE: Do not "auto-fix" company budget here. CompanyBudget is a true admin-controlled value.
  // Demo seed sets a default near the top of this file; real environments should set it via admin tools.

}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });


