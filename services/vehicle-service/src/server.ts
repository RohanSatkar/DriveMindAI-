import crypto from 'node:crypto';
import http from 'node:http';
import { z } from 'zod';
import { InMemoryVehicleStore } from './store.js';
import { VinDecoderService } from './vinDecoder.js';

const DecodeVinSchema = z.object({
  vin: z.string().min(1).max(32),
});

type SubscriptionTier = 'free' | 'pro' | 'fleet';
const FREE_MAX_VEHICLES = 2;

const CreateVehicleSchema = z.object({
  vin: z.string().length(17).nullable().optional(),
  registration_no: z.string().min(2).max(32).nullable().optional(),
  make: z.string().min(1).max(64),
  model: z.string().min(1).max(64),
  year: z.number().int().min(1980).max(2035),
  fuel_type: z.enum(['petrol', 'diesel', 'cng', 'hybrid', 'ev']),
  vehicle_type: z.enum(['car', 'bike', 'ev']),
  odometer_km: z.number().int().min(0).default(0),
  purchase_date: z.string().nullable().optional(),
});

const UpdateVehicleSchema = z.object({
  odometer_km: z.number().int().min(0).optional(),
  registration_no: z.string().min(2).max(32).nullable().optional(),
  vin: z.string().length(17).nullable().optional(),
});

const CreateServiceRecordSchema = z.object({
  performed_at: z.string().min(8),
  performed_by_mechanic_id: z.string().uuid().nullable().optional(),
  tasks_completed: z.array(z.string().min(1)).default([]),
  parts_used: z.array(z.object({ name: z.string(), cost: z.number().nonnegative() })).default([]),
  total_cost: z.number().nonnegative().default(0),
  currency: z.string().min(3).max(8).default('INR'),
  odometer_at_service: z.number().int().min(0).nullable().optional(),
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

export function createVehicleServer(
  store = new InMemoryVehicleStore(),
  vinDecoder = new VinDecoderService(),
) {
  return http.createServer(async (req, res) => {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/healthz') {
      return sendJson(res, 200, { status: 'ok', service: 'vehicle-service', trace_id: traceId }, traceId);
    }

    const userId = req.headers['x-user-id'] as string | undefined;
    const tier = ((req.headers['x-user-tier'] as string) || 'free') as SubscriptionTier;

    if (!userId) {
      return sendJson(res, 401, { title: 'Unauthorized', status: 401, detail: 'Missing user identity' }, traceId, true);
    }

    if (req.method === 'POST' && url.pathname === '/v1/vehicles/decode-vin') {
      let body: unknown;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
      }
      const parsed = DecodeVinSchema.safeParse(body);
      if (!parsed.success) {
        return sendJson(res, 400, { title: 'Validation Error', status: 400, detail: 'Missing vin' }, traceId, true);
      }
      try {
        const decoded = await vinDecoder.decode(parsed.data.vin);
        return sendJson(res, 200, decoded, traceId);
      } catch (err) {
        return sendJson(
          res,
          400,
          { title: 'Invalid VIN', status: 400, detail: err instanceof Error ? err.message : 'Invalid VIN' },
          traceId,
          true,
        );
      }
    }

    if (url.pathname === '/v1/vehicles') {
      if (req.method === 'GET') {
        return sendJson(res, 200, { vehicles: store.listByUser(userId) }, traceId);
      }

      if (req.method === 'POST') {
        if (tier === 'free' && store.countByUser(userId) >= FREE_MAX_VEHICLES) {
          return sendJson(
            res,
            403,
            {
              type: 'https://drivemind.ai/errors/tier-limit',
              code: 'TIER_LIMIT_REACHED',
              title: 'Subscription Limit Reached',
              status: 403,
              detail: `Free tier allows up to ${FREE_MAX_VEHICLES} vehicles`,
            },
            traceId,
            true,
          );
        }

        let body: unknown;
        try {
          body = await readJson(req);
        } catch {
          return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
        }

        const parsed = CreateVehicleSchema.safeParse(body);
        if (!parsed.success) {
          return sendJson(
            res,
            400,
            { title: 'Validation Error', status: 400, detail: 'Invalid vehicle payload', errors: parsed.error.flatten() },
            traceId,
            true,
          );
        }

        const vehicle = store.createVehicle(userId, {
          vin: parsed.data.vin ?? null,
          registration_no: parsed.data.registration_no ?? null,
          make: parsed.data.make,
          model: parsed.data.model,
          year: parsed.data.year,
          fuel_type: parsed.data.fuel_type,
          vehicle_type: parsed.data.vehicle_type,
          odometer_km: parsed.data.odometer_km,
          purchase_date: parsed.data.purchase_date ?? null,
        });
        return sendJson(res, 201, { vehicle }, traceId);
      }
    }

    const vehicleMatch = url.pathname.match(/^\/v1\/vehicles\/([^/]+)$/);
    if (vehicleMatch) {
      const vehicleId = vehicleMatch[1];
      const existing = store.findById(vehicleId);
      if (!existing || existing.user_id !== userId) {
        return sendJson(res, 404, { title: 'Not Found', status: 404, detail: 'Vehicle not found' }, traceId, true);
      }

      if (req.method === 'GET') {
        return sendJson(res, 200, { vehicle: existing }, traceId);
      }

      if (req.method === 'PATCH') {
        let body: unknown;
        try {
          body = await readJson(req);
        } catch {
          return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
        }
        const parsed = UpdateVehicleSchema.safeParse(body);
        if (!parsed.success) {
          return sendJson(res, 400, { title: 'Validation Error', status: 400, detail: 'Invalid update payload' }, traceId, true);
        }
        const updated = store.updateVehicle(vehicleId, parsed.data);
        return sendJson(res, 200, { vehicle: updated }, traceId);
      }

      if (req.method === 'DELETE') {
        store.deleteVehicle(vehicleId);
        return sendJson(res, 200, { deleted: true }, traceId);
      }
    }

    const serviceMatch = url.pathname.match(/^\/v1\/vehicles\/([^/]+)\/service-records$/);
    if (serviceMatch) {
      const vehicleId = serviceMatch[1];
      const existing = store.findById(vehicleId);
      if (!existing || existing.user_id !== userId) {
        return sendJson(res, 404, { title: 'Not Found', status: 404, detail: 'Vehicle not found' }, traceId, true);
      }

      if (req.method === 'GET') {
        return sendJson(res, 200, { service_records: store.listServiceRecords(vehicleId) }, traceId);
      }

      if (req.method === 'POST') {
        let body: unknown;
        try {
          body = await readJson(req);
        } catch {
          return sendJson(res, 400, { title: 'Invalid JSON', status: 400, detail: 'Malformed JSON' }, traceId, true);
        }
        const parsed = CreateServiceRecordSchema.safeParse(body);
        if (!parsed.success) {
          return sendJson(res, 400, { title: 'Validation Error', status: 400, detail: 'Invalid service record' }, traceId, true);
        }
        const record = store.addServiceRecord(vehicleId, {
          ...parsed.data,
          performed_by_mechanic_id: parsed.data.performed_by_mechanic_id ?? null,
          odometer_at_service: parsed.data.odometer_at_service ?? null,
        });
        return sendJson(res, 201, { service_record: record }, traceId);
      }
    }

    return sendJson(res, 404, { title: 'Not Found', status: 404, detail: `Route ${url.pathname} not found` }, traceId, true);
  });
}
