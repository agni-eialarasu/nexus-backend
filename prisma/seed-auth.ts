/**
 * Seeds the "test" tenant (cmlit8w860000kgmzhrquo79g) with a join code
 * and creates a default admin user.
 *
 * Run: npx ts-node prisma/seed-auth.ts
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const TENANT_ID = 'cmlit8w860000kgmzhrquo79g';
  const TENANT_CODE = 'TEST-2026-NEXUS';

  // Upsert the test tenant with a join code
  const tenant = await prisma.tenant.upsert({
    where: { id: TENANT_ID },
    update: {
      code: TENANT_CODE,
    },
    create: {
      id: TENANT_ID,
      slug: 'test',
      name: 'Test Organization',
      code: TENANT_CODE,
    },
  });
  console.log(`Tenant "${tenant.name}" — code: ${tenant.code}`);

  // Create a default admin user if one doesn't exist
  const adminEmail = 'admin@test.com';
  const existing = await prisma.user.findFirst({ where: { email: adminEmail, tenantId: TENANT_ID } });
  if (!existing) {
    const hashedPassword = await bcrypt.hash('admin123', 10);
    const admin = await prisma.user.create({
      data: {
        id: `admin-${Date.now()}`,
        email: adminEmail,
        password: hashedPassword,
        username: 'admin',
        displayName: 'Admin',
        firstName: 'Admin',
        lastName: 'User',
        cognitoGroups: [],
        tenantId: TENANT_ID,
        isOrgAdmin: true,
        permissions: {
          pages: {
            overview: 'global',
            dashboard: 'global',
            'strategic-alignment': 'global',
            portfolios: 'global',
            requests: 'global',
            projects: 'global',
            financials: 'global',
            capacity: 'global',
            okrs: 'global',
            roadmaps: 'global',
            raid: 'global',
            templates: 'global',
            timesheets: 'global',
            team: 'global',
            beacon: 'global',
            settings: 'global',
          },
        },
      },
    });
    console.log(`Admin user created: ${admin.email} / admin123`);
  } else {
    // Ensure existing admin has a password
    if (!existing.password) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await prisma.user.update({
        where: { id: existing.id },
        data: { password: hashedPassword },
      });
      console.log(`Admin user password set: ${existing.email} / admin123`);
    } else {
      console.log(`Admin user already exists: ${existing.email}`);
    }
  }

  // Seed default tenant roles
  const defaultRoles = ['Manager', 'IT', 'Engineering', 'Product', 'Operations', 'Executive', 'HR', 'Finance'];
  for (const roleName of defaultRoles) {
    await prisma.tenantRole.upsert({
      where: { tenantId_name: { tenantId: TENANT_ID, name: roleName } },
      update: {},
      create: { tenantId: TENANT_ID, name: roleName },
    });
  }
  console.log(`Seeded ${defaultRoles.length} tenant roles`);

  console.log('\n--- Seed complete ---');
  console.log(`Tenant code to join: ${TENANT_CODE}`);
  console.log(`Admin login: admin@test.com / admin123`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
