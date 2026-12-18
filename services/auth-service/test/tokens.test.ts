import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  TokenManager,
  verifyPkceChallenge,
} from '../src/tokens.js';
import { createAuthServer } from '../src/server.js';

describe('JWT, PKCE, and rotating refresh tokens', () => {
  it('validates PKCE S256 code_verifier against code_challenge', () => {
    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    assert.equal(verifyPkceChallenge(verifier, challenge), true);
    assert.equal(verifyPkceChallenge(`${verifier}x`, challenge), false);
    assert.equal(verifyPkceChallenge('too-short', challenge), false);
  });

  it('enforces 15m access token expiry and revokes family on refresh token reuse', () => {
    const mgr = new TokenManager('test-secret-key-do-not-use-in-prod');
    const t0 = 1_700_000_000_000;
    const session = mgr.issueSession(
      { id: 'u-1', role: 'user', subscription_tier: 'free', data_region: 'ap-south-1' },
      t0,
    );

    assert.equal(session.expires_in, ACCESS_TOKEN_TTL_SECONDS);
    assert.equal(session.refresh_expires_in, REFRESH_TOKEN_TTL_SECONDS);

    // Valid at t0 + 14m
    const claims = mgr.verifyAccessToken(session.access_token, Math.floor(t0 / 1000) + 840);
    assert.equal(claims.sub, 'u-1');

    // Expired at t0 + 15m
    assert.throws(() => mgr.verifyAccessToken(session.access_token, Math.floor(t0 / 1000) + 900), /JWT expired/);

    // Rotate once -> succeeds
    const rotated = mgr.rotateRefreshToken(session.refresh_token, t0 + 60_000);
    assert.notEqual(rotated.refresh_token, session.refresh_token);

    // Reusing old refresh token triggers family revocation
    assert.throws(() => mgr.rotateRefreshToken(session.refresh_token, t0 + 120_000), /family revoked/);
    // Even the newly issued token in that family is now rejected
    assert.throws(() => mgr.rotateRefreshToken(rotated.refresh_token, t0 + 130_000), /family revoked/);
  });

  it('exposes /v1/auth/token/issue and /v1/auth/token/refresh endpoints', async () => {
    const server = createAuthServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    const reg = await fetch(`${base}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_provider: 'email',
        auth0_sub: 'auth0|tok1',
        name: 'Tester',
        email: 'tok@example.com',
      }),
    });
    const { user } = (await reg.json()) as { user: { id: string } };

    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

    const issueRes = await fetch(`${base}/v1/auth/token/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id, code_verifier: verifier, code_challenge: challenge }),
    });
    assert.equal(issueRes.status, 200);
    const issued = (await issueRes.json()) as { access_token: string; refresh_token: string };

    const refreshRes = await fetch(`${base}/v1/auth/token/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: issued.refresh_token }),
    });
    assert.equal(refreshRes.status, 200);
    const refreshed = (await refreshRes.json()) as { refresh_token: string };
    assert.notEqual(refreshed.refresh_token, issued.refresh_token);

    // Replay returns 401
    const replayRes = await fetch(`${base}/v1/auth/token/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: issued.refresh_token }),
    });
    assert.equal(replayRes.status, 401);

    server.close();
  });
});
