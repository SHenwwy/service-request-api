import { setTimeout as sleep } from 'node:timers/promises';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'supertest';
import { DataSource, type QueryRunner } from 'typeorm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

beforeAll(async () => {
  app = await createTestApp();
  db = app.get(DataSource);
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDatabase(db);
  customer = await insertCustomer(db);
});

const times = <T>(count: number, make: () => Promise<T>) =>
  Promise.all(Array.from({ length: count }, make));
const accept = (providerId: string, requestId: string) =>
  asProvider(app, providerId).post(`/requests/${requestId}/accept`);
const statuses = (responses: Response[]) => responses.map(({ status }) => status).sort();

describe('parallel requests', () => {
  const ROUNDS = 25;
  const PARALLEL = 20;

  it('lets exactly one of many providers accept a request', async () => {
    const providers = await times(PARALLEL, () => insertProvider(db));

    for (let round = 0; round < ROUNDS; round++) {
      const id = await insertRequest(db, customer);

      const responses = await Promise.all(providers.map((provider) => accept(provider, id)));

      expect(statuses(responses)).toEqual([200, ...Array<number>(PARALLEL - 1).fill(409)]);
      const winner = providers[responses.findIndex(({ status }) => status === 200)];
      expect(await findRequest(db, id)).toMatchObject({ status: 'ACCEPTED', provider_id: winner });

      // Frees the winner, so every round starts with all providers able to accept.
      await db.query(`UPDATE service_requests SET status = 'COMPLETED' WHERE id = $1`, [id]);
    }
  });

  it('lets one provider accept only one of many requests', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const provider = await insertProvider(db);
      const ids = await times(PARALLEL, () => insertRequest(db, customer));

      const responses = await Promise.all(ids.map((id) => accept(provider, id)));

      expect(statuses(responses)).toEqual([200, ...Array<number>(PARALLEL - 1).fill(409)]);
      const assigned = await db.query<{ id: string }[]>(
        'SELECT id FROM service_requests WHERE provider_id = $1',
        [provider],
      );
      expect(assigned).toHaveLength(1);
    }
  });

  it('answers every copy of the same accept with success and one assignment', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const provider = await insertProvider(db);
      const id = await insertRequest(db, customer);

      const responses = await times(PARALLEL, async () => accept(provider, id));

      expect(statuses(responses)).toEqual(Array<number>(PARALLEL).fill(200));
      expect(new Set(responses.map(({ text }) => text)).size).toBe(1);
    }
  });

  it('lets either accept or cancel win, never both', async () => {
    for (let round = 0; round < ROUNDS * 2; round++) {
      const provider = await insertProvider(db);
      const id = await insertRequest(db, customer);

      const responses = await Promise.all([
        accept(provider, id),
        // Accept needs more queries, so without a varying head start cancel would always win.
        // The forced interleavings below prove both orders without relying on this.
        sleep(round % 10).then(() => asCustomer(app, customer).post(`/requests/${id}/cancel`)),
      ]);

      expect(statuses(responses)).toEqual([200, 409]);
      const winner = responses.find(({ status }) => status === 200);
      const { status } = winner?.body as { status: string };
      expect(await findRequest(db, id)).toMatchObject({
        status,
        provider_id: status === 'ACCEPTED' ? provider : null,
      });
    }
  });
});

/**
 * These do not depend on timing. A raw connection holds a lock, the test waits until PostgreSQL
 * itself reports the competitor as blocked on it, and only then lets the holder finish.
 */
describe('forced interleavings', () => {
  let holder: QueryRunner;

  beforeEach(async () => {
    holder = db.createQueryRunner();
    await holder.startTransaction();
  });
  afterEach(async () => {
    if (holder.isTransactionActive) await holder.rollbackTransaction();
    await holder.release();
  });

  async function waitUntilBlocked(expected = 1): Promise<void> {
    for (let attempt = 0; attempt < 300; attempt++) {
      const [row] = await db.query<{ blocked: number }[]>(
        `SELECT count(*)::int AS blocked FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      if (row?.blocked === expected) return;
      await sleep(10);
    }
    throw new Error(`Expected ${expected} session(s) to be waiting for a lock`);
  }

  /** Starts the call now. A supertest request is otherwise only sent once it is awaited. */
  const start = (call: PromiseLike<Response>): Promise<Response> => Promise.resolve(call);

  const holdAssignment = (providerId: string, requestId: string) =>
    holder.query(
      `UPDATE service_requests SET status = 'ACCEPTED', provider_id = $1 WHERE id = $2`,
      [providerId, requestId],
    );

  it('makes the second provider wait, then lose, when the first commits', async () => {
    const [first, second] = [await insertProvider(db), await insertProvider(db)];
    const id = await insertRequest(db, customer);
    await holdAssignment(first, id);

    const pending = start(accept(second, id));
    await waitUntilBlocked();
    await holder.commitTransaction();

    const response = await pending;
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'REQUEST_NOT_PENDING' });
    expect((await findRequest(db, id)).provider_id).toBe(first);
  });

  it('lets the second provider win when the first rolls back', async () => {
    const [first, second] = [await insertProvider(db), await insertProvider(db)];
    const id = await insertRequest(db, customer);
    await holdAssignment(first, id);

    const pending = start(accept(second, id));
    await waitUntilBlocked();
    await holder.rollbackTransaction();

    expect((await pending).status).toBe(200);
    expect((await findRequest(db, id)).provider_id).toBe(second);
  });

  it('makes a cancel wait, then lose, to the accept ahead of it', async () => {
    const provider = await insertProvider(db);
    const id = await insertRequest(db, customer);
    await holdAssignment(provider, id);

    const pending = start(asCustomer(app, customer).post(`/requests/${id}/cancel`));
    await waitUntilBlocked();
    await holder.commitTransaction();

    expect((await pending).status).toBe(409);
    expect(await findRequest(db, id)).toMatchObject({ status: 'ACCEPTED', provider_id: provider });
  });

  it('makes an accept wait, then lose, to the cancel ahead of it', async () => {
    const provider = await insertProvider(db);
    const id = await insertRequest(db, customer);
    await holder.query(`UPDATE service_requests SET status = 'CANCELLED' WHERE id = $1`, [id]);

    const pending = start(accept(provider, id));
    await waitUntilBlocked();
    await holder.commitTransaction();

    expect((await pending).status).toBe(409);
    expect(await findRequest(db, id)).toMatchObject({ status: 'CANCELLED', provider_id: null });
  });

  it('stops two raw connections from giving one provider two active requests', async () => {
    const provider = await insertProvider(db);
    const [one, two] = [await insertRequest(db, customer), await insertRequest(db, customer)];
    await holdAssignment(provider, one);

    // No service code on either side: only the partial unique index can stop this.
    const competitor = db
      .query(`UPDATE service_requests SET status = 'ACCEPTED', provider_id = $1 WHERE id = $2`, [
        provider,
        two,
      ])
      .catch((error: unknown) => error);
    await waitUntilBlocked();
    await holder.commitTransaction();

    expect(await competitor).toMatchObject({
      constraint: 'uq_service_requests_one_active_per_provider',
    });
    expect((await findRequest(db, two)).status).toBe('PENDING');
  });

  it('makes an accept wait for the availability change ahead of it', async () => {
    const provider = await insertProvider(db);
    const id = await insertRequest(db, customer);
    await holder.query(`UPDATE providers SET availability = 'UNAVAILABLE' WHERE user_id = $1`, [
      provider,
    ]);

    const pending = start(accept(provider, id));
    await waitUntilBlocked();
    await holder.commitTransaction();

    const response = await pending;
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  it('queues copies of one accept behind the provider lock, and all succeed', async () => {
    const provider = await insertProvider(db);
    const id = await insertRequest(db, customer);
    await holder.query('SELECT 1 FROM providers WHERE user_id = $1 FOR UPDATE', [provider]);

    const pending = Array.from({ length: 5 }, () => start(accept(provider, id)));
    await waitUntilBlocked(5);
    await holder.commitTransaction();

    expect(statuses(await Promise.all(pending))).toEqual([200, 200, 200, 200, 200]);
  });
});
