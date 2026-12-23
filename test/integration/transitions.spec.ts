import type { NestExpressApplication } from '@nestjs/platform-express';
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

beforeAll(async () => {
  app = await createTestApp();
  db = app.get(DataSource);
});
afterAll(() => app.close());
beforeEach(() => resetDatabase(db));

/**
 * Every status against every action, always by the person entitled to act: the owner cancels, the
 * assigned provider completes, and an available provider with no other job accepts.
 */
describe('transition matrix', () => {
  it.each<[string, 'accept' | 'complete' | 'cancel', number, string]>([
    ['PENDING', 'accept', 200, 'ACCEPTED'],
    ['PENDING', 'complete', 409, 'INVALID_STATUS_TRANSITION'],
    ['PENDING', 'cancel', 200, 'CANCELLED'],
    ['ACCEPTED', 'accept', 409, 'REQUEST_NOT_PENDING'],
    ['ACCEPTED', 'complete', 200, 'COMPLETED'],
    ['ACCEPTED', 'cancel', 409, 'INVALID_STATUS_TRANSITION'],
    ['COMPLETED', 'accept', 409, 'REQUEST_NOT_PENDING'],
    ['COMPLETED', 'complete', 409, 'INVALID_STATUS_TRANSITION'],
    ['COMPLETED', 'cancel', 409, 'INVALID_STATUS_TRANSITION'],
    ['CANCELLED', 'accept', 409, 'REQUEST_NOT_PENDING'],
    // Nobody is assigned to a cancelled request, so no provider may see it.
    ['CANCELLED', 'complete', 404, 'REQUEST_NOT_FOUND'],
    ['CANCELLED', 'cancel', 409, 'INVALID_STATUS_TRANSITION'],
  ])('%s + %s -> %i %s', async (status, action, expectedStatus, outcome) => {
    const customer = await insertCustomer(db);
    const assigned = await insertProvider(db);
    const newcomer = await insertProvider(db);
    const isAssigned = status === 'ACCEPTED' || status === 'COMPLETED';
    const id = await insertRequest(db, customer, {
      status,
      provider_id: isAssigned ? assigned : null,
    });
    const before = await findRequest(db, id);
    const actor = {
      accept: asProvider(app, newcomer),
      complete: asProvider(app, assigned),
      cancel: asCustomer(app, customer),
    }[action];

    const response = await actor.post(`/requests/${id}/${action}`).expect(expectedStatus);

    if (expectedStatus === 200) {
      expect(response.body).toMatchObject({ id, status: outcome });
      expect((await findRequest(db, id)).status).toBe(outcome);
    } else {
      expect(response.body).toMatchObject({ code: outcome });
      expect(await findRequest(db, id)).toEqual(before);
    }
  });
});
