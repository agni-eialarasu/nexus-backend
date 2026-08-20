import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IntegrationType, Prisma } from '@prisma/client';
import crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { requireTenantId } from '../tenant/tenant.util';

type UpsertPayload = {
  name?: string;
  status?: string;
  baseUrl?: string | null;
  email?: string | null;
  workspaceId?: string | null;
  spaceKey?: string | null;
  apiToken?: string | null;
  apiKey?: string | null;
  config?: any;
};

function normalizeType(type: string): IntegrationType {
  const t = String(type || '').toUpperCase();
  if (t === 'JIRA') return IntegrationType.JIRA;
  if (t === 'JELLYFISH') return IntegrationType.JELLYFISH;
  if (t === 'BONUSLY') return IntegrationType.BONUSLY;
  throw new Error(`Unsupported integration type: ${type}`);
}

function maskSecret(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = String(v);
  if (s.length <= 6) return '••••••';
  return `••••••${s.slice(-4)}`;
}

@Injectable()
export class IntegrationsConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private getKey(): Buffer | null {
    const raw = process.env.INTEGRATIONS_ENCRYPTION_KEY || '';
    if (!raw) return null;
    try {
      const buf = Buffer.from(raw, 'base64');
      if (buf.length !== 32) return null;
      return buf;
    } catch {
      return null;
    }
  }

  private encrypt(plain: string): string {
    const key = this.getKey();
    if (!key) return plain; // fallback (demo)
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(Buffer.from(plain, 'utf8')), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('base64')}.${tag.toString('base64')}.${ciphertext.toString('base64')}`;
  }

  private decrypt(stored: string): string {
    const key = this.getKey();
    if (!key) return stored; // fallback (demo)
    if (!stored.startsWith('v1:')) return stored;
    const payload = stored.slice(3);
    const [ivB64, tagB64, ctB64] = payload.split('.');
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(ctB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plain.toString('utf8');
  }

  async list() {
    const rows = await this.prisma.integration.findMany({ orderBy: { type: 'asc' } });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      status: r.status,
      name: r.name,
      baseUrl: r.baseUrl,
      email: r.email,
      workspaceId: r.workspaceId,
      spaceKey: r.spaceKey,
      hasApiToken: !!r.apiToken,
      hasApiKey: !!r.apiKey,
      apiTokenMasked: maskSecret(r.apiToken ? this.decrypt(r.apiToken) : null),
      apiKeyMasked: maskSecret(r.apiKey ? this.decrypt(r.apiKey) : null),
      updatedAt: r.updatedAt,
    }));
  }

  async getOne(type: string) {
    const t = normalizeType(type);
    const row = await this.prisma.integration.findUnique({ where: { type: t } });
    if (!row) return null;
    return {
      id: row.id,
      type: row.type,
      status: row.status,
      name: row.name,
      baseUrl: row.baseUrl,
      email: row.email,
      workspaceId: row.workspaceId,
      spaceKey: row.spaceKey,
      apiTokenMasked: maskSecret(row.apiToken ? this.decrypt(row.apiToken) : null),
      apiKeyMasked: maskSecret(row.apiKey ? this.decrypt(row.apiKey) : null),
      updatedAt: row.updatedAt,
    };
  }

  async upsert(type: string, payload: UpsertPayload) {
    const t = normalizeType(type);
    const tenantId = requireTenantId();
    const data: Prisma.IntegrationUncheckedCreateInput = {
      id: undefined as any,
      tenantId,
      type: t,
      name:
        payload.name ||
        (t === IntegrationType.JIRA
          ? 'Jira'
          : t === IntegrationType.JELLYFISH
            ? 'Jellyfish'
            : 'Bonusly'),
      status: (payload.status as any) || 'ACTIVE',
      baseUrl: payload.baseUrl ?? undefined,
      email: payload.email ?? undefined,
      workspaceId: payload.workspaceId ?? undefined,
      spaceKey: payload.spaceKey ?? undefined,
      apiToken: payload.apiToken != null && payload.apiToken !== '' ? this.encrypt(String(payload.apiToken)) : undefined,
      apiKey: payload.apiKey != null && payload.apiKey !== '' ? this.encrypt(String(payload.apiKey)) : undefined,
      config: payload.config ?? undefined,
    };

    return await this.prisma.integration.upsert({
      where: { type: t },
      create: data,
      update: {
        name: data.name,
        status: data.status as any,
        baseUrl: data.baseUrl,
        email: data.email,
        workspaceId: data.workspaceId,
        spaceKey: data.spaceKey,
        config: data.config,
        ...(payload.apiToken !== undefined ? { apiToken: data.apiToken ?? null } : {}),
        ...(payload.apiKey !== undefined ? { apiKey: data.apiKey ?? null } : {}),
      },
    });
  }

  async reveal(type: string) {
    const t = normalizeType(type);
    const row = await this.prisma.integration.findUnique({ where: { type: t } });
    if (!row) return null;
    return {
      type: row.type,
      apiToken: row.apiToken ? this.decrypt(row.apiToken) : null,
      apiKey: row.apiKey ? this.decrypt(row.apiKey) : null,
    };
  }

  async importFromEnv() {
    const jiraBaseUrl = this.configService.get<string>('JIRA_BASE_URL') || '';
    const jiraEmail = this.configService.get<string>('JIRA_EMAIL') || '';
    const jiraApiToken = this.configService.get<string>('JIRA_API_TOKEN') || '';

    const ops: Array<Promise<any>> = [];

    ops.push(
      this.upsert('JIRA', {
        name: 'Jira',
        status: 'ACTIVE',
        baseUrl: jiraBaseUrl || undefined,
        email: jiraEmail || undefined,
        apiToken: jiraApiToken || undefined,
      } as any),
    );

    await Promise.all(ops);
    return this.list();
  }

  async getDecrypted(type: IntegrationType) {
    const row = await this.prisma.integration.findUnique({ where: { type } });
    if (!row) return null;
    return {
      ...row,
      apiToken: row.apiToken ? this.decrypt(row.apiToken) : null,
      apiKey: row.apiKey ? this.decrypt(row.apiKey) : null,
    };
  }
}


