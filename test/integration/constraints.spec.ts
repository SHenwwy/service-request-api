import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  findRequest,
  insertCustomer,
  insertProvider,
  insertRequest,
  resetDatabase,
} from '../setup/fixtures.js';
import { connectTestDatabase } from '../setup/test-data-source.js';

/** Raw SQL that bypasses the service entirely. Only the schema can reject it. */
let db: DataSource;
let customer: string;
let provider: string;

beforeAll(async () => {
  db = await connectTestDatabase();
});
afterAll(() => db.destroy());
beforeEach(async () => {
  await resetDatabase(db);
  customer = await insertCustomer(db);
  provider = await insertProvider(db);
});

describe('one active request per provider', () => {
  const secondActive = { constraint: 'uq_service_requests_one_active_per_provider' };

  it('rejects inserting a second accepted request', async () => {
    await insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider });

    await expect(
      insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider }),
    ).rejects.toMatchObject(secondActive);
  });

  it('rejects updating a second request to accepted', async () => {
    await insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider });
    const second = await insertRequest(db, customer);

    await expect(
      db.query(`UPDATE service_requests SET status = 'ACCEPTED', provider_id = $1 WHERE id = $2`, [
        provider,
        second,
      ]),
    ).rejects.toMatchObject(secondActive);
    expect((await findRequest(db, second)).status).toBe('PENDING');
  });

  it('allows any number of completed requests next to one active request', async () => {
    await insertRequest(db, customer, { status: 'COMPLETED', provider_id: provider });
    await insertRequest(db, customer, { status: 'COMPLETED', provider_id: provider });

    await expect(
      insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider }),
    ).resolves.toBeDefined();
  });
});

describe('status and provider agree', () => {
  it.each(['ACCEPTED', 'COMPLETED'])('rejects %s without a provider', async (status) => {
    await expect(insertRequest(db, customer, { status })).rejects.toMatchObject({
      constraint: 'ck_service_requests_status_provider',
    });
  });

  it.each(['PENDING', 'CANCELLED'])('rejects %s with a provider', async (status) => {
    await expect(
      insertRequest(db, customer, { status, provider_id: provider }),
    ).rejects.toMatchObject({ constraint: 'ck_service_requests_status_provider' });
  });

  it('rejects an unknown status', async () => {
    await expect(insertRequest(db, customer, { status: 'STARTED' })).rejects.toThrow(/enum/);
  });
});

describe('coordinates', () => {
  it.each([
    ['pickup_latitude', 90.0001],
    ['pickup_latitude', -90.0001],
    ['pickup_longitude', 180.0001],
    ['pickup_longitude', -180.0001],
    ['destination_latitude', 90.0001],
    ['destination_latitude', -90.0001],
    ['destination_longitude', 180.0001],
    ['destination_longitude', -180.0001],
    ['pickup_latitude', 'NaN'],
    ['destination_longitude', 'Infinity'],
  ])('rejects %s = %s', async (column, value) => {
    await expect(insertRequest(db, customer, { [column]: value })).rejects.toMatchObject({
      constraint: `ck_service_requests_${column}`,
    });
  });

  it('rejects a missing coordinate', async () => {
    await expect(insertRequest(db, customer, { pickup_latitude: null })).rejects.toThrow(
      /not-null/,
    );
  });

  it('accepts the exact limits', async () => {
    await expect(
      insertRequest(db, customer, {
        pickup_latitude: -90,
        pickup_longitude: 180,
        destination_latitude: 90,
        destination_longitude: -180,
      }),
    ).resolves.toBeDefined();
  });
});

describe('users and references', () => {
  it('treats emails as unique regardless of letter case', async () => {
    const insert = 'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)';
    await db.query(insert, ['someone@example.com', 'hash', 'CUSTOMER']);

    await expect(
      db.query(insert, ['SomeOne@Example.com', 'hash', 'CUSTOMER']),
    ).rejects.toMatchObject({ constraint: 'uq_users_email_lower' });
  });

  it('rejects a request for a customer that does not exist', async () => {
    await expect(insertRequest(db, randomUUID())).rejects.toMatchObject({
      constraint: 'fk_service_requests_customer',
    });
  });

  it('rejects assigning a user who is not a provider', async () => {
    await expect(
      insertRequest(db, customer, { status: 'ACCEPTED', provider_id: customer }),
    ).rejects.toMatchObject({ constraint: 'fk_service_requests_provider' });
  });
});
