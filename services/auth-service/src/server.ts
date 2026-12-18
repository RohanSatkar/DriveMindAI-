import crypto from 'node:crypto';
import http from 'node:http';
import { z } from 'zod';
import { InMemoryUserStore } from './store.js';
import { TokenManager, verifyPkceChallenge } from './tokens.js';

const IssueTokenSchema = z.object({
  user_id: z.string().uuid(),
  code_verifier: z.string().min(43).max(128),
  code_challenge: z.string().min(43).max(128),
});

const RefreshTokenSchema = z.object({
  refresh_token: z.string().min(16),
});

const RegisterSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(8).max(20).optional(),
    name: z.string().min(1).max(255),
    auth_provider: z.enum(['email', 'phone_otp', 'google', 'apple']),
    auth0_sub: z.string().min(3).max(255),
    locale: z.string().min(2).max(16).optional(),
    data_region: z.enum(['ap-south-1', 'us-east-1', 'eu-west-1']).optional(),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: 'Either email or phone must be provided',
  });

const UpdateMeSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  locale: z.string().min(2).max(16).optional(),
  preferences: z
    .object({
      maintenance_reminder_days_before: z.number().int().min(1).max(90).optional(),
      notify_push: z.boolean().optional(),
      notify_sms: z.boolean().optional(),
      notify_email: z.boolean().optional(),
      notify_whatsapp: z.boolean().optional(),
      preferred_distance_unit: z.enum(['km', 'mi']).optional(),
    })
    .optional(),
});

function readJson(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown, traceId: string, isProblem = false) {
  res.writeHead(status, {
    'Content-Type': isProblem ? 'application/problem+json' : 'application/json',
    'X-Trace-Id': traceId,
  });
  res.end(JSON.stringify(body));
}

export function createAuthServer(
  store = new InMemoryUserStore(),
  tokenManager = new TokenManager(process.env.JWT_SIGNING_SECRET ?? 'dev-only-secret-change-in-vault'),
) {
  return http.createServer(async (req, res) => {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/healthz') {
      return sendJson(res, 200, { status: 'ok', service: 'auth-service', trace_id: traceId }, traceId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/token/issue') {
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
      }
      const parsed = IssueTokenSchema.safeParse(body);
      if (!parsed.success) {
        return sendJson(res, 400, { title: 'Validation Error', status: 400, detail: 'Invalid token request' }, traceId, true);
      }
      if (!verifyPkceChallenge(parsed.data.code_verifier, parsed.data.code_challenge)) {
        return sendJson(res, 401, { title: 'Unauthorized', status: 401, detail: 'PKCE verification failed' }, traceId, true);
      }
      const user = store.findById(parsed.data.user_id);
      if (!user) {
        return sendJson(res, 404, { title: 'Not Found', status: 404, detail: 'User not found' }, traceId, true);
      }
      return sendJson(res, 200, tokenManager.issueSession(user), traceId);
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/token/refresh') {
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
      }
      const parsed = RefreshTokenSchema.safeParse(body);
      if (!parsed.success) {
        return sendJson(res, 400, { title: 'Validation Error', status: 400, detail: 'Missing refresh_token' }, traceId, true);
      }
      try {
        const rotated = tokenManager.rotateRefreshToken(parsed.data.refresh_token);
        return sendJson(res, 200, rotated, traceId);
      } catch (err) {
        return sendJson(
          res,
          401,
          { title: 'Unauthorized', status: 401, detail: err instanceof Error ? err.message : 'Invalid refresh token' },
          traceId,
          true,
        );
      }
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/register') {
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(
          res,
          400,
          { type: 'about:blank', title: 'Invalid JSON', status: 400, detail: 'Malformed JSON body' },
          traceId,
          true,
        );
      }

      const parsed = RegisterSchema.safeParse(body);
      if (!parsed.success) {
        return sendJson(
          res,
          400,
          {
            type: 'https://drivemind.ai/errors/validation',
            title: 'Validation Error',
            status: 400,
            detail: 'Registration payload failed validation',
            errors: parsed.error.flatten().fieldErrors,
          },
          traceId,
          true,
        );
      }

      const { user, created } = store.upsertFromAuth(parsed.data);
      return sendJson(res, created ? 201 : 200, { user, created }, traceId);
    }

    if (url.pathname === '/v1/users/me') {
      const userId = req.headers['x-user-id'] as string | undefined;
      if (!userId) {
        return sendJson(
          res,
          401,
          { type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Missing user identity' },
          traceId,
          true,
        );
      }

      if (req.method === 'GET') {
        const user = store.findById(userId);
        if (!user) {
          return sendJson(res, 404, { title: 'Not Found', status: 404, detail: 'User not found' }, traceId, true);
        }
        return sendJson(res, 200, { user }, traceId);
      }

      if (req.method === 'PATCH') {
        let body: unknown;
        try {
          body = await readJson(req);
        } catch {
          return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
        }
        const parsed = UpdateMeSchema.safeParse(body);
        if (!parsed.success) {
          return sendJson(
            res,
            400,
            { title: 'Validation Error', status: 400, detail: 'Invalid update payload', errors: parsed.error.flatten() },
            traceId,
            true,
          );
        }
        const updated = store.updatePreferences(userId, parsed.data);
        if (!updated) {
          return sendJson(res, 404, { title: 'Not Found', status: 404, detail: 'User not found' }, traceId, true);
        }
        return sendJson(res, 200, { user: updated }, traceId);
      }
    }

    return sendJson(res, 404, { title: 'Not Found', status: 404, detail: `Route ${url.pathname} not found` }, traceId, true);
  });
}
