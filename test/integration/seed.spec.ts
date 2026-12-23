import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { verifyPassword } from '../../src/auth/passwords.js';
import { SEED_PASSWORD, seed } from '../../src/database/seed.js';
import { resetDatabase } from '../setup/fixtures.js';
import { connectTestDatabase } from '../setup/test-data-source.js';

let db: DataSource;

beforeAll(async () => {
  db = await connectTestDatabase();
});
afterAll(() => db.destroy());
beforeEach(() => resetDatabase(db));

const counts = () =>
  db.query(`SELECT (SELECT count(*)::int FROM users) AS users,
                   (SELECT count(*)::int FROM providers) AS providers,
                   (SELECT count(*)::int FROM service_requests) AS requests`);

it('creates both roles, and running it again changes nothing', async () => {
  await seed(db, 'development');
  expect(await counts()).toEqual([{ users: 5, providers: 3, requests: 2 }]);

  await db.query(`UPDATE providers SET availability = 'UNAVAILABLE'`);
  await seed(db, 'development');

  expect(await counts()).toEqual([{ users: 5, providers: 3, requests: 2 }]);
  expect(await db.query(`SELECT 1 FROM providers WHERE availability = 'AVAILABLE'`)).toEqual([]);
});

it('stores passwords as Argon2id hashes', async () => {
  await seed(db, 'development');
  const users = await db.query<{ password_hash: string }[]>('SELECT password_hash FROM users');

  for (const { password_hash } of users) {
    expect(password_hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(password_hash, SEED_PASSWORD)).toBe(true);
  }
});

it('refuses to run in production', async () => {
  await expect(seed(db, 'production')).rejects.toThrow(/production/);
  expect(await counts()).toEqual([{ users: 0, providers: 0, requests: 0 }]);
});
