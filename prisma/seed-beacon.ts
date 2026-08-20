// @ts-nocheck
/**
 * Seeds the Beacon capability model for a tenant from the LifeStance snapshot
 * (prisma/beacon-seed-data.json, converted from the original Beacon data.js).
 *
 * Idempotent: wipes the tenant's existing Beacon data, then re-inserts.
 * Run:  npx ts-node prisma/seed-beacon.ts [tenantId]
 *       (defaults to the test tenant cmlit8w860000kgmzhrquo79g)
 */
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const DEFAULT_TENANT_ID = 'cmlit8w860000kgmzhrquo79g';

async function main() {
  const tenantId = process.argv[2] || DEFAULT_TENANT_ID;

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    console.error(`Tenant ${tenantId} not found. Aborting.`);
    process.exit(1);
  }

  const dataPath = path.join(__dirname, 'beacon-seed-data.json');
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

  // ---- Wipe existing Beacon data for this tenant (child-first) ----
  await prisma.beaconInitiativeCapability.deleteMany({ where: { tenantId } });
  await prisma.beaconCapabilityApplication.deleteMany({ where: { tenantId } });
  await prisma.beaconSubCapability.deleteMany({ where: { tenantId } });
  await prisma.beaconCapability.deleteMany({ where: { tenantId } });
  await prisma.beaconInitiative.deleteMany({ where: { tenantId } });
  await prisma.beaconApplication.deleteMany({ where: { tenantId } });
  await prisma.beaconDomain.deleteMany({ where: { tenantId } });

  // ---- Applications (build oldId -> newId map) ----
  const appIdMap = new Map<string, string>();
  for (const a of data.applications) {
    const created = await prisma.beaconApplication.create({
      data: {
        tenantId,
        name: a.name,
        vendor: a.vendor ?? null,
        type: a.type ?? null,
        cost: a.cost ?? 0,
        status: a.status ?? 'tolerate',
        lifecycle: a.lifecycle ?? null,
      },
    });
    appIdMap.set(a.id, created.id);
  }

  // ---- Domains -> Capabilities -> Sub-capabilities ----
  const capIdMap = new Map<string, string>();
  const capAppLinks: Array<{ capabilityId: string; applicationId: string }> = [];

  for (let di = 0; di < data.domains.length; di++) {
    const d = data.domains[di];
    const domain = await prisma.beaconDomain.create({
      data: {
        tenantId,
        name: d.name,
        description: d.desc ?? null,
        color: d.color ?? '#95B925',
        owner: d.owner ?? null,
        sortOrder: di,
      },
    });

    for (let ci = 0; ci < d.caps.length; ci++) {
      const c = d.caps[ci];
      const cap = await prisma.beaconCapability.create({
        data: {
          tenantId,
          domainId: domain.id,
          name: c.n,
          purpose: c.p ?? null,
          maturity: c.m ?? 1,
          pain: c.pa ?? 1,
          importance: c.s ?? 1,
          targetMaturity: c.tgt ?? (c.m ?? 1),
          tier: c.tier ?? 'Core',
          spend: c.spend ?? 0,
          owner: c.owner ?? null,
          sortOrder: ci,
          subCapabilities: {
            create: (c.subs || []).map((s: any, si: number) => ({
              tenantId,
              name: s.n,
              purpose: s.p ?? null,
              maturity: s.m ?? 1,
              pain: s.pa ?? 1,
              importance: s.s ?? 1,
              targetMaturity: s.tgt ?? (s.m ?? 1),
              sortOrder: si,
            })),
          },
        },
      });
      capIdMap.set(c.id, cap.id);

      for (const oldAppId of c.apps || []) {
        const applicationId = appIdMap.get(oldAppId);
        if (applicationId) capAppLinks.push({ capabilityId: cap.id, applicationId });
      }
    }
  }

  if (capAppLinks.length) {
    await prisma.beaconCapabilityApplication.createMany({
      data: capAppLinks.map((l) => ({ tenantId, ...l })),
      skipDuplicates: true,
    });
  }

  // ---- Initiatives + capability links ----
  const initCapLinks: Array<{ initiativeId: string; capabilityId: string }> = [];
  for (const i of data.initiatives) {
    const init = await prisma.beaconInitiative.create({
      data: {
        tenantId,
        name: i.name,
        horizon: i.horizon ?? 'Now',
        cost: i.cost ?? 0,
        status: i.status ?? 'Proposed',
        owner: i.owner ?? null,
        outcome: i.outcome ?? null,
        confidence: i.confidence ?? 'Medium',
      },
    });
    for (const oldCapId of i.caps || []) {
      const capabilityId = capIdMap.get(oldCapId);
      if (capabilityId) initCapLinks.push({ initiativeId: init.id, capabilityId });
    }
  }
  if (initCapLinks.length) {
    await prisma.beaconInitiativeCapability.createMany({
      data: initCapLinks.map((l) => ({ tenantId, ...l })),
      skipDuplicates: true,
    });
  }

  console.log(
    `Beacon seeded for tenant ${tenant.name} (${tenantId}): ` +
      `${data.domains.length} domains, ${capIdMap.size} capabilities, ` +
      `${appIdMap.size} applications, ${data.initiatives.length} initiatives, ` +
      `${capAppLinks.length} cap-app links, ${initCapLinks.length} init-cap links.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
