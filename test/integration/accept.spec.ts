import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { asCustomer, asProvider } from '../setup/api-client.js';
import {
  findRequest,
  insertCustomer,
  insertProvider,
  insertRequest,
  resetDatabase,
} from '../setup/fixtures.js';
import { createTestApp } from '../setup/test-app.js';

let app: NestExpressApplication;
let db: DataSource;
let customer: string;
let provider: string;

beforeAll(async () => {
  app = await createTestApp();
  db = app.get(DataSource);
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDatabase(db);
  customer = await insertCustomer(db);
  provider = await insertProvider(db);
});

const accept = (providerId: string, requestId: string) =>
  asProvider(app, providerId).post(`/requests/${requestId}/accept`);

it('runs the whole flow: create, accept, complete, then accept the next one', async () => {
  const point = { latitude: 30, longitude: 31 };
  const created = await asCustomer(app, customer)
    .post('/requests', { pickup: point, destination: point })
    .expect(201);
  const { id } = created.body as { id: string };

  const accepted = await accept(provider, id).expect(200);
  expect(accepted.body).toMatchObject({ id, status: 'ACCEPTED', providerId: provider });

  const completed = await asProvider(app, provider).post(`/requests/${id}/complete`).expect(200);
  expect(completed.body).toMatchObject({ id, status: 'COMPLETED', providerId: provider });

  await accept(provider, await insertRequest(db, customer)).expect(200);
});

it('moves the modified timestamp', async () => {
  const id = await insertRequest(db, customer);
  await db.query(`UPDATE service_requests SET updated_at = now() - interval '1 hour'`);
  const before = await findRequest(db, id);
  await accept(provider, id).expect(200);

  const after = await findRequest(db, id);
  expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  expect(after.created_at).toEqual(before.created_at);
});

it('refuses an unavailable provider', async () => {
  const away = await insertProvider(db, 'UNAVAILABLE');
  const id = await insertRequest(db, customer);

  const response = await accept(away, id).expect(409);

  expect(response.body).toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  expect(await findRequest(db, id)).toMatchObject({ status: 'PENDING', provider_id: null });
});

it('refuses a second active request', async () => {
  await accept(provider, await insertRequest(db, customer)).expect(200);
  const second = await insertRequest(db, customer);

  const response = await accept(provider, second).expect(409);

  expect(response.body).toMatchObject({ code: 'PROVIDER_HAS_ACTIVE_REQUEST' });
  expect(await findRequest(db, second)).toMatchObject({ status: 'PENDING', provider_id: null });
});

it('tells a provider who lost the race, but not who won', async () => {
  const winner = await insertProvider(db);
  const id = await insertRequest(db, customer, { status: 'ACCEPTED', provider_id: winner });

  const response = await accept(provider, id).expect(409);

  expect(response.body).toMatchObject({ code: 'REQUEST_NOT_PENDING' });
  expect(response.text).not.toContain(winner);
});

it('answers a repeated accept with the same result and changes nothing', async () => {
  const id = await insertRequest(db, customer);
  const first = await accept(provider, id).expect(200);
  await db.query(`UPDATE providers SET availability = 'UNAVAILABLE'`);

  const retry = await accept(provider, id).expect(200);

  expect(retry.body).toEqual(first.body);
});

it('does not treat a finished job as a repeated accept', async () => {
  const id = await insertRequest(db, customer, { status: 'COMPLETED', provider_id: provider });
  const response = await accept(provider, id).expect(409);
  expect(response.body).toMatchObject({ code: 'REQUEST_NOT_PENDING' });
});

it('answers 404 for a request that does not exist', async () => {
  const response = await accept(provider, randomUUID()).expect(404);
  expect(response.body).toMatchObject({ code: 'REQUEST_NOT_FOUND' });
});
