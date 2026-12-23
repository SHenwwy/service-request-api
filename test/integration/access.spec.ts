import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

describe('every protected route needs a valid token', () => {
  const id = randomUUID();
  const routes = [
    ['patch', '/providers/me/availability'],
    ['post', '/requests'],
    ['get', '/requests'],
    ['get', `/requests/${id}`],
    ['post', `/requests/${id}/accept`],
    ['post', `/requests/${id}/complete`],
    ['post', `/requests/${id}/cancel`],
  ] as const;

  it.each(routes)('%s %s', async (method, path) => {
    const http = request(app.getHttpServer());
    const expired = app
      .get(JwtService)
      .sign({ sub: randomUUID(), role: 'CUSTOMER' }, { expiresIn: -1 });

    await http[method](path).expect(401);
    await http[method](path).set('Authorization', 'Bearer nonsense').expect(401);
    await http[method](path).set('Authorization', `Bearer ${expired}`).expect(401);
  });
});

describe('roles', () => {
  it('stops customers from accepting or completing, even their own request', async () => {
    const id = await insertRequest(db, customer);
    await asCustomer(app, customer).post(`/requests/${id}/accept`).expect(403);
    await asCustomer(app, customer).post(`/requests/${id}/complete`).expect(403);
  });

  it('stops providers from cancelling, even their own job', async () => {
    const id = await insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider });
    await asProvider(app, provider).post(`/requests/${id}/cancel`).expect(403);
  });
});

describe('unrelated users', () => {
  it('hides a request from a customer who tries to cancel it', async () => {
    const id = await insertRequest(db, customer);
    const before = await findRequest(db, id);
    const stranger = asCustomer(app, await insertCustomer(db));

    const response = await stranger.post(`/requests/${id}/cancel`).expect(404);

    expect(response.body).toMatchObject({ code: 'REQUEST_NOT_FOUND' });
    expect(await findRequest(db, id)).toEqual(before);
  });

  it('hides a job from another provider who tries to complete it', async () => {
    const id = await insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider });
    const before = await findRequest(db, id);
    const stranger = asProvider(app, await insertProvider(db));

    const response = await stranger.post(`/requests/${id}/complete`).expect(404);

    expect(response.body).toMatchObject({ code: 'REQUEST_NOT_FOUND' });
    expect(await findRequest(db, id)).toEqual(before);
  });
});

it.each(['accept', 'complete', 'cancel'])('rejects a malformed id on %s', async (action) => {
  const client = action === 'cancel' ? asCustomer(app, customer) : asProvider(app, provider);
  const response = await client.post(`/requests/1%20OR%201=1/${action}`).expect(400);
  expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
});
