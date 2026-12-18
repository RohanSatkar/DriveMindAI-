import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidVinChecksum, VinDecoderService } from '../src/vinDecoder.js';
import { createVehicleServer } from '../src/server.js';

describe('VIN decoder and recall lookup', () => {
  it('validates ISO 3779 VIN check digits and caches decoded results', async () => {
    // Valid sample 2021 Toyota RAV4 VIN (check digit '3' at index 8)
    const validVin = '2T3P1RFV3MW123456';
    assert.equal(isValidVinChecksum(validVin), true);
    assert.equal(isValidVinChecksum('2T3P1RFV9MW123456'), false);
    assert.equal(isValidVinChecksum('SHORTVIN'), false);

    const decoder = new VinDecoderService();
    const first = await decoder.decode(validVin);
    assert.equal(first.make, 'Toyota');
    assert.equal(first.year, 2021);
    assert.equal(first.cached, false);

    const second = await decoder.decode(validVin);
    assert.equal(second.cached, true);
  });

  it('exposes POST /v1/vehicles/decode-vin endpoint', async () => {
    const server = createVehicleServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const base = `http://127.0.0.1:${addr.port}`;

      const res = await fetch(`${base}/v1/vehicles/decode-vin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'u1' },
        body: JSON.stringify({ vin: '2T3P1RFV3MW123456' }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { make: string; year: number };
      assert.equal(body.make, 'Toyota');
      assert.equal(body.year, 2021);

      const bad = await fetch(`${base}/v1/vehicles/decode-vin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'u1' },
        body: JSON.stringify({ vin: 'INVALIDVIN1234567' }),
      });
      assert.equal(bad.status, 400);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

