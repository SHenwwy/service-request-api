import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asCustomer, asProvider } from '../setup/api-client.js';
import { findRequest, insertCustomer, insertProvider, resetDatabase } from '../setup/fixtures.js';
import { createTestApp } from '../setup/test-app.js';

const pickup = { latitude: 30.0444, longitude: 31.2357 };
const destination = { latitude: 29.9792, longitude: 31.1342 };

let app: NestExpressApplication;
let db: DataSource;
let customer: string;

beforeAll(async () => {
  app = await createTestApp();
  db = app.get(DataSource);
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDatabase(db);
  customer = await insertCustomer(db);
});

describe('POST /requests', () => {
  it('creates a pending, unassigned request owned by the caller', async () => {
    const response = await asCustomer(app, customer)
      .post('/requests', { pickup, destination })
      .expect(201);

    expect(response.body).toEqual({
      id: expect.any(String) as string,
      customerId: customer,
      providerId: null,
      status: 'PENDING',
      pickup,
      destination,
      createdAt: expect.any(String) as string,
      updatedAt: expect.any(String) as string,
    });
    const { id } = response.body as { id: string };
    expect(await findRequest(db, id)).toMatchObject({
      customer_id: customer,
      provider_id: null,
      status: 'PENDING',
      pickup_latitude: pickup.latitude,
      pickup_longitude: pickup.longitude,
      destination_latitude: destination.latitude,
      destination_longitude: destination.longitude,
    });
  });

  it('accepts the exact coordinate limits, including zero', async () => {
    await asCustomer(app, customer)
      .post('/requests', {
        pickup: { latitude: -90, longitude: 180 },
        destination: { latitude: 0, longitude: 0 },
      })
      .expect(201);
  });

  it('is not for providers', async () => {
    const provider = await insertProvider(db);
    await asProvider(app, provider).post('/requests', { pickup, destination }).expect(403);
  });

  it.each<[string, object, string]>([
    ['no body', {}, 'pickup'],
    ['a missing destination', { pickup }, 'destination'],
    ['a missing latitude', { pickup: { longitude: 1 }, destination }, 'pickup.latitude'],
    [
      'a numeric string',
      { pickup: { ...pickup, latitude: '30.1' }, destination },
      'pickup.latitude',
    ],
    ['null', { pickup: { ...pickup, longitude: null }, destination }, 'pickup.longitude'],
    ['latitude above 90', { pickup: { ...pickup, latitude: 90.01 }, destination }, 'latitude'],
    ['latitude below -90', { pickup: { ...pickup, latitude: -90.01 }, destination }, 'latitude'],
    [
      'longitude above 180',
      { pickup, destination: { ...destination, longitude: 180.01 } },
      'destination.longitude',
    ],
    [
      'longitude below -180',
      { pickup, destination: { ...destination, longitude: -180.01 } },
      'destination.longitude',
    ],
    ['a list instead of a point', { pickup: [pickup], destination }, 'pickup'],
    ['text instead of a point', { pickup: 'here', destination }, 'pickup'],
    [
      'an unknown nested field',
      { pickup: { ...pickup, altitude: 5 }, destination },
      'pickup.property altitude',
    ],
    ['a client-chosen customer', { pickup, destination, customerId: 'x' }, 'customerId'],
    ['a client-chosen provider', { pickup, destination, providerId: 'x' }, 'providerId'],
    ['a client-chosen status', { pickup, destination, status: 'ACCEPTED' }, 'status'],
  ])('rejects %s', async (_case, body, mentions) => {
    const response = await asCustomer(app, customer).post('/requests', body).expect(400);

    const { code, details } = response.body as { code: string; details: string[] };
    expect(code).toBe('VALIDATION_FAILED');
    expect(details.join('\n')).toContain(mentions);
    expect(await db.query('SELECT 1 FROM service_requests')).toEqual([]);
  });

  it('rejects a number too large for JavaScript', async () => {
    const response = await asCustomer(app, customer)
      .post('/requests')
      .set('Content-Type', 'application/json')
      .send(
        '{"pickup":{"latitude":1e999,"longitude":0},"destination":{"latitude":0,"longitude":0}}',
      );
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});
