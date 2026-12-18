import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleServer } from '../src/server.js';
import { InMemoryVehicleStore } from '../src/store.js';

describe('vehicle-service CRUD, tier limits, and service records', () => {
  it('supports car, bike, and ev profiles and enforces free tier 2-vehicle cap', async () => {
    const store = new InMemoryVehicleStore();
    const server = createVehicleServer(store);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    const headers = { 'Content-Type': 'application/json', 'x-user-id': 'user-1', 'x-user-tier': 'free' };

    const carRes = await fetch(`${base}/v1/vehicles`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ make: 'Honda', model: 'City', year: 2022, fuel_type: 'petrol', vehicle_type: 'car', odometer_km: 24500 }),
    });
    assert.equal(carRes.status, 201);
    const { vehicle: car } = (await carRes.json()) as { vehicle: { id: string } };

    const bikeRes = await fetch(`${base}/v1/vehicles`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ make: 'TVS', model: 'Apache RTR 160', year: 2023, fuel_type: 'petrol', vehicle_type: 'bike', odometer_km: 8200 }),
    });
    assert.equal(bikeRes.status, 201);

    // 3rd vehicle on free tier -> 403 TIER_LIMIT_REACHED
    const thirdRes = await fetch(`${base}/v1/vehicles`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ make: 'Tata', model: 'Nexon EV', year: 2024, fuel_type: 'ev', vehicle_type: 'ev', odometer_km: 1500 }),
    });
    assert.equal(thirdRes.status, 403);
    const errBody = (await thirdRes.json()) as { code: string };
    assert.equal(errBody.code, 'TIER_LIMIT_REACHED');

    // Pro tier allows adding EV
    const proRes = await fetch(`${base}/v1/vehicles`, {
      method: 'POST',
      headers: { ...headers, 'x-user-tier': 'pro' },
      body: JSON.stringify({ make: 'Tata', model: 'Nexon EV', year: 2024, fuel_type: 'ev', vehicle_type: 'ev', odometer_km: 1500 }),
    });
    assert.equal(proRes.status, 201);

    // Add service record emits service.completed event
    const svcRes = await fetch(`${base}/v1/vehicles/${car.id}/service-records`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        performed_at: '2026-10-15',
        tasks_completed: ['oil_change', 'filter_replacement'],
        parts_used: [{ name: 'Engine Oil 5W30', cost: 2200 }],
        total_cost: 3500,
      }),
    });
    assert.equal(svcRes.status, 201);
    assert.equal(store.emittedEvents.length, 1);
    assert.equal(store.emittedEvents[0].topic, 'service.completed');

    server.close();
    server.closeAllConnections();
  });
});

