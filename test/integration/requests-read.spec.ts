import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, asCustomer, asProvider } from '../setup/api-client.js';
import { insertCustomer, insertProvider, insertRequest, resetDatabase } from '../setup/fixtures.js';
import { createTestApp } from '../setup/test-app.js';

let app: NestExpressApplication;
let db: DataSource;
let customer: string;
let otherCustomer: string;
let provider: string;
let otherProvider: string;
/** Created oldest to newest, one per situation that visibility depends on. */
let requests: Record<'pending' | 'othersPending' | 'mine' | 'othersJob' | 'cancelled', string>;

beforeAll(async () => {
  app = await createTestApp();
  db = app.get(DataSource);
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDatabase(db);
  [customer, otherCustomer] = [await insertCustomer(db), await insertCustomer(db)];
  [provider, otherProvider] = [await insertProvider(db), await insertProvider(db)];
  requests = {
    pending: await insertRequest(db, customer),
    othersPending: await insertRequest(db, otherCustomer),
    mine: await insertRequest(db, customer, { status: 'ACCEPTED', provider_id: provider }),
    othersJob: await insertRequest(db, otherCustomer, {
      status: 'ACCEPTED',
      provider_id: otherProvider,
    }),
    cancelled: await insertRequest(db, customer, { status: 'CANCELLED' }),
  };
});

interface Page {
  data: { id: string }[];
  total: number;
  limit: number;
  offset: number;
}

async function list(client: ApiClient, query = ''): Promise<string[]> {
  const response = await client.get(`/requests${query}`).expect(200);
  return (response.body as Page).data.map(({ id }) => id);
}

describe('GET /requests', () => {
  it('shows a customer only their own requests, newest first', async () => {
    const { pending, mine, cancelled } = requests;
    expect(await list(asCustomer(app, customer))).toEqual([cancelled, mine, pending]);
  });

  it('shows an available provider the pending pool plus their own jobs', async () => {
    const { pending, othersPending, mine } = requests;
    expect(await list(asProvider(app, provider))).toEqual([mine, othersPending, pending]);
  });

  it('shows an unavailable provider only their own jobs', async () => {
    await db.query(`UPDATE providers SET availability = 'UNAVAILABLE' WHERE user_id = $1`, [
      provider,
    ]);
    expect(await list(asProvider(app, provider))).toEqual([requests.mine]);
  });

  it('filters by status without widening what the caller may see', async () => {
    expect(await list(asCustomer(app, customer), '?status=PENDING')).toEqual([requests.pending]);
    expect(await list(asProvider(app, provider), '?status=ACCEPTED')).toEqual([requests.mine]);
    expect(await list(asProvider(app, provider), '?status=CANCELLED')).toEqual([]);
  });

  it('pages without gaps or repeats, even when timestamps are identical', async () => {
    await db.query('UPDATE service_requests SET created_at = now()');
    const everything = await list(asCustomer(app, customer));

    const pages: string[] = [];
    for (let offset = 0; offset < 3; offset++) {
      const response = await asCustomer(app, customer)
        .get(`/requests?limit=1&offset=${offset}`)
        .expect(200);
      const page = response.body as Page;
      expect(page).toMatchObject({ total: 3, limit: 1, offset });
      pages.push(...page.data.map(({ id }) => id));
    }

    expect(pages).toEqual(everything);
    expect(pages).toEqual(pages.toSorted().reverse());
  });

  it('returns 20 requests by default and 100 at most', async () => {
    const byDefault = await asCustomer(app, customer).get('/requests').expect(200);
    expect(byDefault.body).toMatchObject({ limit: 20, offset: 0 });
    await asCustomer(app, customer).get('/requests?limit=100').expect(200);
  });

  it.each([
    'limit=0',
    'limit=101',
    'limit=ten',
    'limit=1.5',
    'limit=1&limit=2',
    'offset=-1',
    'offset=1e30',
    'status=DONE',
    'customerId=someone',
  ])('rejects ?%s', async (query) => {
    const response = await asCustomer(app, customer).get(`/requests?${query}`).expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});

describe('GET /requests/:id', () => {
  const expectHidden = async (client: ApiClient, id: string) => {
    const response = await client.get(`/requests/${id}`).expect(404);
    expect(response.body).toMatchObject({ code: 'REQUEST_NOT_FOUND' });
  };

  it('returns a request the caller may see, without personal details', async () => {
    const response = await asProvider(app, provider).get(`/requests/${requests.mine}`).expect(200);

    expect(response.body).toMatchObject({ id: requests.mine, status: 'ACCEPTED' });
    expect(response.text).not.toMatch(/email|password|example\.com/i);
  });

  it('hides another customer’s request exactly like a missing one', async () => {
    await expectHidden(asCustomer(app, customer), requests.othersPending);
    await expectHidden(asCustomer(app, customer), randomUUID());
  });

  it('hides another provider’s job', async () => {
    await expectHidden(asProvider(app, provider), requests.othersJob);
  });

  it('hides pending requests from an unavailable provider', async () => {
    const away = await insertProvider(db, 'UNAVAILABLE');
    await expectHidden(asProvider(app, away), requests.pending);
  });

  it('rejects a malformed id', async () => {
    const response = await asCustomer(app, customer).get('/requests/42').expect(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: ['id must be a UUID'],
    });
  });
});
