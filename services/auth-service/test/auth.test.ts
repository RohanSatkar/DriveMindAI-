import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthServer } from '../src/server.js';

describe('auth-service registration and profile', () => {
  it('registers users across email, phone_otp, google, and apple idempotently', async () => {
    const server = createAuthServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    const providers = [
      { auth_provider: 'email', auth0_sub: 'auth0|u1', name: 'Arjun', email: 'arjun@example.com' },
      { auth_provider: 'phone_otp', auth0_sub: 'sms|u2', name: 'Ravi', phone: '+919876543210' },
      { auth_provider: 'google', auth0_sub: 'google-oauth2|u3', name: 'Sarah', email: 'sarah@example.com' },
      { auth_provider: 'apple', auth0_sub: 'apple|u4', name: 'Marcus', email: 'marcus@example.com' },
    ];

    for (const payload of providers) {
      const res1 = await fetch(`${base}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res1.status, 201);
      const body1 = (await res1.json()) as { created: boolean; user: { id: string; auth_provider: string } };
      assert.equal(body1.created, true);
      assert.equal(body1.user.auth_provider, payload.auth_provider);

      // Idempotent second call returns 200
      const res2 = await fetch(`${base}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res2.status, 200);
      const body2 = (await res2.json()) as { created: boolean; user: { id: string } };
      assert.equal(body2.created, false);
      assert.equal(body2.user.id, body1.user.id);
    }

    server.close();
  });

  it('reads and updates user language and notification preferences', async () => {
    const server = createAuthServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    const reg = await fetch(`${base}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_provider: 'phone_otp',
        auth0_sub: 'sms|pref1',
        name: 'Arjun',
        phone: '+919876543211',
      }),
    });
    const { user } = (await reg.json()) as { user: { id: string } };

    const patch = await fetch(`${base}/v1/users/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': user.id },
      body: JSON.stringify({
        locale: 'hi',
        preferences: { notify_whatsapp: true, maintenance_reminder_days_before: 7 },
      }),
    });
    assert.equal(patch.status, 200);
    const updated = (await patch.json()) as {
      user: { locale: string; preferences: { notify_whatsapp: boolean; maintenance_reminder_days_before: number } };
    };
    assert.equal(updated.user.locale, 'hi');
    assert.equal(updated.user.preferences.notify_whatsapp, true);
    assert.equal(updated.user.preferences.maintenance_reminder_days_before, 7);

    server.close();
  });

  it('rejects registration missing both email and phone', async () => {
    const server = createAuthServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');

    const res = await fetch(`http://127.0.0.1:${addr.port}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_provider: 'email', auth0_sub: 'auth0|bad', name: 'Bad' }),
    });
    assert.equal(res.status, 400);
    server.close();
  });
});
