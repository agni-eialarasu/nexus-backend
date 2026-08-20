import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { withScores } from './beacon.scoring';

// Shapes returned to the client mirror the original BEACON_DATA so the
// frontend port maps cleanly. Scores (target/gap/ps) are derived here.

@Injectable()
export class BeaconService {
  constructor(private prisma: PrismaService) {}

  // ---- Full model (one call powers every view) ----
  async getModel() {
    const [domains, applications, initiatives] = await Promise.all([
      this.prisma.beaconDomain.findMany({
        orderBy: { sortOrder: 'asc' },
        include: {
          capabilities: {
            orderBy: { sortOrder: 'asc' },
            include: {
              subCapabilities: { orderBy: { sortOrder: 'asc' } },
              applications: { select: { applicationId: true } },
              initiatives: { select: { initiativeId: true } },
            },
          },
        },
      }),
      this.prisma.beaconApplication.findMany({
        orderBy: { cost: 'desc' },
        include: { capabilities: { select: { capabilityId: true } } },
      }),
      this.prisma.beaconInitiative.findMany({
        orderBy: { createdAt: 'asc' },
        include: { capabilities: { select: { capabilityId: true } } },
      }),
    ]);

    return {
      domains: domains.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        color: d.color,
        owner: d.owner,
        capabilities: d.capabilities.map((c) => {
          const scored = withScores({
            maturity: c.maturity,
            pain: c.pain,
            importance: c.importance,
            targetMaturity: c.targetMaturity,
          });
          return {
            id: c.id,
            name: c.name,
            purpose: c.purpose,
            maturity: c.maturity,
            pain: c.pain,
            importance: c.importance,
            tier: c.tier,
            spend: c.spend,
            owner: c.owner,
            target: scored.target,
            gap: scored.gap,
            ps: scored.ps,
            applicationIds: c.applications.map((a) => a.applicationId),
            initiativeIds: c.initiatives.map((i) => i.initiativeId),
            subCapabilities: c.subCapabilities.map((s) => {
              const ss = withScores({
                maturity: s.maturity,
                pain: s.pain,
                importance: s.importance,
                targetMaturity: s.targetMaturity,
              });
              return {
                id: s.id,
                name: s.name,
                purpose: s.purpose,
                maturity: s.maturity,
                pain: s.pain,
                importance: s.importance,
                target: ss.target,
                gap: ss.gap,
                ps: ss.ps,
              };
            }),
          };
        }),
      })),
      applications: applications.map((a) => ({
        id: a.id,
        name: a.name,
        vendor: a.vendor,
        type: a.type,
        cost: a.cost,
        status: a.status,
        lifecycle: a.lifecycle,
        capabilityIds: a.capabilities.map((c) => c.capabilityId),
      })),
      initiatives: initiatives.map((i) => ({
        id: i.id,
        name: i.name,
        horizon: i.horizon,
        cost: i.cost,
        status: i.status,
        owner: i.owner,
        outcome: i.outcome,
        confidence: i.confidence,
        capabilityIds: i.capabilities.map((c) => c.capabilityId),
      })),
    };
  }

  // ---- Domains ----
  createDomain(data: any) {
    return this.prisma.beaconDomain.create({ data: this.domainData(data) });
  }
  async updateDomain(id: string, data: any) {
    await this.ensure('beaconDomain', id);
    return this.prisma.beaconDomain.update({ where: { id }, data: this.domainData(data, true) });
  }
  async deleteDomain(id: string) {
    await this.ensure('beaconDomain', id);
    return this.prisma.beaconDomain.delete({ where: { id } });
  }
  private domainData(d: any, partial = false) {
    const out: any = {};
    for (const k of ['name', 'description', 'color', 'owner', 'sortOrder'] as const) {
      if (!partial || d[k] !== undefined) out[k] = d[k];
    }
    if (!partial && d.domainId === undefined) return out;
    return out;
  }

  // ---- Capabilities ----
  async createCapability(data: any) {
    const { applicationIds, initiativeIds, ...rest } = data;
    const cap = await this.prisma.beaconCapability.create({ data: this.capData(rest) });
    await this.setCapabilityApplications(cap.id, applicationIds);
    await this.setCapabilityInitiatives(cap.id, initiativeIds);
    return cap;
  }
  async updateCapability(id: string, data: any) {
    await this.ensure('beaconCapability', id);
    const { applicationIds, initiativeIds, ...rest } = data;
    const cap = await this.prisma.beaconCapability.update({ where: { id }, data: this.capData(rest, true) });
    if (applicationIds !== undefined) await this.setCapabilityApplications(id, applicationIds);
    if (initiativeIds !== undefined) await this.setCapabilityInitiatives(id, initiativeIds);
    return cap;
  }
  async deleteCapability(id: string) {
    await this.ensure('beaconCapability', id);
    return this.prisma.beaconCapability.delete({ where: { id } });
  }
  private capData(c: any, partial = false) {
    const out: any = {};
    for (const k of ['domainId', 'name', 'purpose', 'maturity', 'pain', 'importance', 'targetMaturity', 'tier', 'spend', 'owner', 'sortOrder'] as const) {
      if (!partial || c[k] !== undefined) out[k] = c[k];
    }
    return out;
  }

  // ---- Sub-capabilities ----
  createSubCapability(data: any) {
    return this.prisma.beaconSubCapability.create({ data: this.subData(data) });
  }
  async updateSubCapability(id: string, data: any) {
    await this.ensure('beaconSubCapability', id);
    return this.prisma.beaconSubCapability.update({ where: { id }, data: this.subData(data, true) });
  }
  async deleteSubCapability(id: string) {
    await this.ensure('beaconSubCapability', id);
    return this.prisma.beaconSubCapability.delete({ where: { id } });
  }
  private subData(s: any, partial = false) {
    const out: any = {};
    for (const k of ['capabilityId', 'name', 'purpose', 'maturity', 'pain', 'importance', 'targetMaturity', 'sortOrder'] as const) {
      if (!partial || s[k] !== undefined) out[k] = s[k];
    }
    return out;
  }

  // ---- Applications ----
  async createApplication(data: any) {
    const { capabilityIds, ...rest } = data;
    const app = await this.prisma.beaconApplication.create({ data: this.appData(rest) });
    await this.setApplicationCapabilities(app.id, capabilityIds);
    return app;
  }
  async updateApplication(id: string, data: any) {
    await this.ensure('beaconApplication', id);
    const { capabilityIds, ...rest } = data;
    const app = await this.prisma.beaconApplication.update({ where: { id }, data: this.appData(rest, true) });
    if (capabilityIds !== undefined) await this.setApplicationCapabilities(id, capabilityIds);
    return app;
  }
  async deleteApplication(id: string) {
    await this.ensure('beaconApplication', id);
    return this.prisma.beaconApplication.delete({ where: { id } });
  }
  private appData(a: any, partial = false) {
    const out: any = {};
    for (const k of ['name', 'vendor', 'type', 'cost', 'status', 'lifecycle'] as const) {
      if (!partial || a[k] !== undefined) out[k] = a[k];
    }
    return out;
  }

  // ---- Initiatives ----
  async createInitiative(data: any) {
    const { capabilityIds, ...rest } = data;
    const init = await this.prisma.beaconInitiative.create({ data: this.initData(rest) });
    await this.setInitiativeCapabilities(init.id, capabilityIds);
    return init;
  }
  async updateInitiative(id: string, data: any) {
    await this.ensure('beaconInitiative', id);
    const { capabilityIds, ...rest } = data;
    const init = await this.prisma.beaconInitiative.update({ where: { id }, data: this.initData(rest, true) });
    if (capabilityIds !== undefined) await this.setInitiativeCapabilities(id, capabilityIds);
    return init;
  }
  async deleteInitiative(id: string) {
    await this.ensure('beaconInitiative', id);
    return this.prisma.beaconInitiative.delete({ where: { id } });
  }
  private initData(i: any, partial = false) {
    const out: any = {};
    for (const k of ['name', 'horizon', 'cost', 'status', 'owner', 'outcome', 'confidence'] as const) {
      if (!partial || i[k] !== undefined) out[k] = i[k];
    }
    return out;
  }

  // ---- Join helpers ----
  private async setCapabilityApplications(capabilityId: string, applicationIds?: string[]) {
    if (!Array.isArray(applicationIds)) return;
    await this.prisma.beaconCapabilityApplication.deleteMany({ where: { capabilityId } });
    if (applicationIds.length) {
      await this.prisma.beaconCapabilityApplication.createMany({
        data: applicationIds.map((applicationId) => ({ capabilityId, applicationId })) as any,
        skipDuplicates: true,
      });
    }
  }
  private async setApplicationCapabilities(applicationId: string, capabilityIds?: string[]) {
    if (!Array.isArray(capabilityIds)) return;
    await this.prisma.beaconCapabilityApplication.deleteMany({ where: { applicationId } });
    if (capabilityIds.length) {
      await this.prisma.beaconCapabilityApplication.createMany({
        data: capabilityIds.map((capabilityId) => ({ capabilityId, applicationId })) as any,
        skipDuplicates: true,
      });
    }
  }
  private async setCapabilityInitiatives(capabilityId: string, initiativeIds?: string[]) {
    if (!Array.isArray(initiativeIds)) return;
    await this.prisma.beaconInitiativeCapability.deleteMany({ where: { capabilityId } });
    if (initiativeIds.length) {
      await this.prisma.beaconInitiativeCapability.createMany({
        data: initiativeIds.map((initiativeId) => ({ capabilityId, initiativeId })) as any,
        skipDuplicates: true,
      });
    }
  }
  private async setInitiativeCapabilities(initiativeId: string, capabilityIds?: string[]) {
    if (!Array.isArray(capabilityIds)) return;
    await this.prisma.beaconInitiativeCapability.deleteMany({ where: { initiativeId } });
    if (capabilityIds.length) {
      await this.prisma.beaconInitiativeCapability.createMany({
        data: capabilityIds.map((capabilityId) => ({ capabilityId, initiativeId })) as any,
        skipDuplicates: true,
      });
    }
  }

  // Tenant-scoped existence check (middleware filters by tenant); throws if missing.
  private async ensure(model: string, id: string) {
    const found = await (this.prisma as any)[model].findFirst({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException(`${model} ${id} not found`);
  }
}
