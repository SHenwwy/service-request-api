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

const PATH = '/providers/me/availability';

let app: NestExpressApplication;
let db: DataSource;

beforeAll(async () => {
  app = await createTestApp();
  db = app.get(DataSource);
});
afterAll(() => app.close());
beforeEach(() => resetDatabase(db));

async function availabilityOf(providerId: string): Promise<string | undefined> {
  const rows = await db.query<{ availability: string }[]>(
    'SELECT availability FROM providers WHERE user_id = $1',
    [providerId],
  );
  return rows[0]?.availability;
}

it('changes only the calling provider', async () => {
  const me = await insertProvider(db, 'UNAVAILABLE');
  const other = await insertProvider(db, 'UNAVAILABLE');

  const response = await asProvider(app, me).patch(PATH, { availability: 'AVAILABLE' }).expect(200);

  expect(response.body).toEqual({ availability: 'AVAILABLE' });
  expect(await availabilityOf(me)).toBe('AVAILABLE');
  expect(await availabilityOf(other)).toBe('UNAVAILABLE');
});

it('allows going unavailable during an active request, which stays assigned', async () => {
  const provider = await insertProvider(db);
  const id = await insertRequest(db, await insertCustomer(db), {
    status: 'ACCEPTED',
    provider_id: provider,
  });

  await asProvider(app, provider).patch(PATH, { availability: 'UNAVAILABLE' }).expect(200);

  expect(await findRequest(db, id)).toMatchObject({ status: 'ACCEPTED', provider_id: provider });
});

it.each([{}, { availability: 'BUSY' }, { availability: true }, { availability: null }])(
  'rejects %o',
  async (body) => {
    const provider = await insertProvider(db);
    const response = await asProvider(app, provider).patch(PATH, body).expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  },
);

it('is not for customers', async () => {
  const customer = await insertCustomer(db);
  await asCustomer(app, customer).patch(PATH, { availability: 'AVAILABLE' }).expect(403);
});
