import * as jwt from 'jsonwebtoken';
import https from 'https';
import crypto from 'crypto';

type JwksKey = {
  kid: string;
  kty?: string;
  alg?: string;
  x5c?: string[];
  n?: string; // RSA modulus (base64url)
  e?: string; // RSA exponent (base64url)
  crv?: string; // EC curve name (e.g. P-256)
  x?: string; // EC x coordinate (base64url)
  y?: string; // EC y coordinate (base64url)
};

type JwksResponse = {
  keys: JwksKey[];
};

const JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let jwksCache: { keysByKid: Map<string, string>; fetchedAt: number } | null = null;

function getSupabaseUrl(): string {
  return (
    process.env.SUPABASE_URL ||
    process.env.REACT_APP_SUPABASE_URL ||
    ''
  );
}

function fetchJson<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (err) {
            reject(err);
          }
        });
      })
      .on('error', reject);
  });
}

function x5cToPem(x5c: string): string {
  return `-----BEGIN CERTIFICATE-----\n${x5c}\n-----END CERTIFICATE-----\n`;
}

function rsaJwkToPem(n: string, e: string): string {
  const keyObject = crypto.createPublicKey({
    key: { kty: 'RSA', n, e },
    format: 'jwk',
  });
  return keyObject.export({ type: 'spki', format: 'pem' }) as string;
}

function ecJwkToPem(crv: string, x: string, y: string): string {
  const keyObject = crypto.createPublicKey({
    key: { kty: 'EC', crv, x, y },
    format: 'jwk',
  });
  return keyObject.export({ type: 'spki', format: 'pem' }) as string;
}

async function getJwksKeys(): Promise<Map<string, string>> {
  const now = Date.now();
  if (jwksCache && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keysByKid;
  }

  const supabaseUrl = getSupabaseUrl();
  if (!supabaseUrl) {
    throw new Error('SUPABASE_URL is not configured');
  }

  // Try both possible JWKS endpoints
  let jwks: JwksResponse | null = null;
  const urls = [
    new URL('/auth/v1/.well-known/jwks.json', supabaseUrl).toString(),
    new URL('/auth/v1/keys', supabaseUrl).toString(),
  ];

  for (const url of urls) {
    try {
      jwks = await fetchJson<JwksResponse>(url);
      if (jwks?.keys?.length) break;
    } catch {
      // try next URL
    }
  }

  if (!jwks?.keys?.length) {
    throw new Error('Failed to fetch JWKS keys from Supabase');
  }

  const keysByKid = new Map<string, string>();
  for (const key of jwks.keys) {
    if (!key.kid) continue;

    // Handle x5c certificate format
    if (key.x5c && key.x5c.length > 0) {
      keysByKid.set(key.kid, x5cToPem(key.x5c[0]));
    }
    // Handle RSA n/e format
    else if (key.kty === 'RSA' && key.n && key.e) {
      try {
        keysByKid.set(key.kid, rsaJwkToPem(key.n, key.e));
      } catch {
        // skip malformed key
      }
    }
    // Handle EC x/y format (e.g. P-256 / ES256)
    else if (key.kty === 'EC' && key.crv && key.x && key.y) {
      try {
        keysByKid.set(key.kid, ecJwkToPem(key.crv, key.x, key.y));
      } catch {
        // skip malformed key
      }
    }
  }

  jwksCache = { keysByKid, fetchedAt: now };
  return keysByKid;
}

export async function verifySupabaseJwt(token: string): Promise<any> {
  const secret = process.env.SUPABASE_JWT_SECRET || '';

  // Strategy: always try HS256 with the secret first (most Supabase JWTs are HS256).
  // If the secret is set, this handles the common case even if the token header says RS256.
  if (secret) {
    try {
      return jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch {
      // HS256 failed — fall through to try asymmetric verification
    }
  }

  // Fall back to asymmetric verification (RS256/ES256) via JWKS
  const decodedHeader = jwt.decode(token, { complete: true }) as any;
  const alg = decodedHeader?.header?.alg;

  if (alg === 'RS256' || alg === 'ES256') {
    const kid = decodedHeader?.header?.kid;
    if (!kid) {
      throw new Error('JWT kid missing for asymmetric token');
    }
    const keysByKid = await getJwksKeys();
    const pem = keysByKid.get(kid);
    if (!pem) {
      // Clear cache and retry once in case keys were rotated
      jwksCache = null;
      const freshKeys = await getJwksKeys();
      const freshPem = freshKeys.get(kid);
      if (!freshPem) {
        throw new Error(`JWKS key not found for kid: ${kid} (checked ${freshKeys.size} keys)`);
      }
      return jwt.verify(token, freshPem, { algorithms: [alg] });
    }
    return jwt.verify(token, pem, { algorithms: [alg] });
  }

  throw new Error(
    `JWT verification failed: ${secret ? 'HS256 signature mismatch' : 'SUPABASE_JWT_SECRET not set'}, alg=${alg || 'unknown'}`,
  );
}
