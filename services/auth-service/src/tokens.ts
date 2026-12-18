import crypto from 'node:crypto';
import type { DataRegion, SubscriptionTier, UserRole } from './store.js';

export const ACCESS_TOKEN_TTL_SECONDS = 900; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 2_592_000; // 30 days

export interface AccessTokenClaims {
  sub: string;
  role: UserRole;
  tier: SubscriptionTier;
  region: DataRegion;
  jti: string;
  iat: number;
  exp: number;
}

interface RefreshRecord {
  userId: string;
  familyId: string;
  used: boolean;
  expiresAtMs: number;
  role: UserRole;
  tier: SubscriptionTier;
  region: DataRegion;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

/**
 * Verifies an OAuth 2.0 PKCE S256 code_verifier against a stored code_challenge.
 */
export function verifyPkceChallenge(codeVerifier: string, codeChallenge: string): boolean {
  if (codeVerifier.length < 43 || codeVerifier.length > 128) {
    return false;
  }
  const digest = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const a = Buffer.from(digest);
  const b = Buffer.from(codeChallenge);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export class TokenManager {
  private refreshStore = new Map<string, RefreshRecord>();
  private revokedFamilies = new Set<string>();

  constructor(private readonly signingSecret: string) {}

  signAccessToken(
    claims: Pick<AccessTokenClaims, 'sub' | 'role' | 'tier' | 'region'>,
    nowSeconds = Math.floor(Date.now() / 1000),
  ): string {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payloadObj: AccessTokenClaims = {
      ...claims,
      jti: crypto.randomUUID(),
      iat: nowSeconds,
      exp: nowSeconds + ACCESS_TOKEN_TTL_SECONDS,
    };
    const payload = base64UrlEncode(JSON.stringify(payloadObj));
    const sig = crypto.createHmac('sha256', this.signingSecret).update(`${header}.${payload}`).digest('base64url');
    return `${header}.${payload}.${sig}`;
  }

  verifyAccessToken(token: string, nowSeconds = Math.floor(Date.now() / 1000)): AccessTokenClaims {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Malformed JWT');
    }
    const [header, payload, signature] = parts;
    const expected = crypto.createHmac('sha256', this.signingSecret).update(`${header}.${payload}`).digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new Error('Invalid JWT signature');
    }
    const claims = JSON.parse(base64UrlDecode(payload)) as AccessTokenClaims;
    if (claims.exp <= nowSeconds) {
      throw new Error('JWT expired');
    }
    return claims;
  }

  issueSession(
    user: { id: string; role: UserRole; subscription_tier: SubscriptionTier; data_region: DataRegion },
    nowMs = Date.now(),
  ) {
    const familyId = crypto.randomUUID();
    const refreshToken = crypto.randomBytes(32).toString('base64url');
    this.refreshStore.set(refreshToken, {
      userId: user.id,
      familyId,
      used: false,
      expiresAtMs: nowMs + REFRESH_TOKEN_TTL_SECONDS * 1000,
      role: user.role,
      tier: user.subscription_tier,
      region: user.data_region,
    });
    const accessToken = this.signAccessToken(
      { sub: user.id, role: user.role, tier: user.subscription_tier, region: user.data_region },
      Math.floor(nowMs / 1000),
    );
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_expires_in: REFRESH_TOKEN_TTL_SECONDS,
    };
  }

  rotateRefreshToken(refreshToken: string, nowMs = Date.now()) {
    const record = this.refreshStore.get(refreshToken);
    if (!record) {
      throw new Error('Unknown refresh token');
    }
    if (this.revokedFamilies.has(record.familyId)) {
      throw new Error('Token family revoked due to reuse');
    }
    if (record.used) {
      // Replay detected: revoke entire family
      this.revokedFamilies.add(record.familyId);
      throw new Error('Refresh token reuse detected; family revoked');
    }
    if (record.expiresAtMs <= nowMs) {
      throw new Error('Refresh token expired');
    }

    record.used = true;
    const nextRefresh = crypto.randomBytes(32).toString('base64url');
    this.refreshStore.set(nextRefresh, {
      ...record,
      used: false,
      expiresAtMs: nowMs + REFRESH_TOKEN_TTL_SECONDS * 1000,
    });

    const accessToken = this.signAccessToken(
      { sub: record.userId, role: record.role, tier: record.tier, region: record.region },
      Math.floor(nowMs / 1000),
    );

    return {
      access_token: accessToken,
      refresh_token: nextRefresh,
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_expires_in: REFRESH_TOKEN_TTL_SECONDS,
    };
  }
}
