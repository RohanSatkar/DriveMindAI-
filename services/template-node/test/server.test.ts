import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../src/server.js';
import { createPredictionGrpcClient } from '../src/grpcClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_PATH = path.resolve(__dirname, '../../../../packages/proto/drivemind/ai/v1/prediction.proto');

describe('template-node microservice', () => {
  it('GET /healthz returns 200 OK', async () => {
    const server = createAppServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');

    const res = await fetch(`http://127.0.0.1:${addr.port}/healthz`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; service: string };
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'template-node');

    server.close();
  });

  it('GET /healthz with invalid UUID returns RFC 7807 400 Problem Details', async () => {
    const server = createAppServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');

    const res = await fetch(`http://127.0.0.1:${addr.port}/healthz?vehicle_id=not-a-uuid`);
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('content-type'), 'application/problem+json');
    const body = (await res.json()) as { status: number; title: string };
    assert.equal(body.status, 400);
    assert.equal(body.title, 'Validation Error');

    server.close();
  });

  it('loads PredictionService gRPC client from shared proto', () => {
    const client = createPredictionGrpcClient('127.0.0.1:50051', PROTO_PATH);
    assert.ok(client);
    client.close();
  });
});

