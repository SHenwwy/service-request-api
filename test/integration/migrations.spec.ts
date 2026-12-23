import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectTestDatabase } from '../setup/test-data-source.js';

let db: DataSource;

beforeAll(async () => {
  db = await connectTestDatabase();
});
afterAll(() => db.destroy());

/** Everything the migrations own: tables, indexes, constraints and enum types. */
async function schemaObjects(): Promise<string[]> {
  const rows = await db.query<{ name: string }[]>(`
    SELECT 'table ' || tablename AS name FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> 'migrations'
    UNION ALL
    SELECT 'index ' || indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename <> 'migrations'
    UNION ALL
    SELECT 'constraint ' || conname FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace AND conrelid <> 'migrations'::regclass
    UNION ALL
    SELECT 'enum ' || typname FROM pg_type
      WHERE typnamespace = 'public'::regnamespace AND typtype = 'e'
    ORDER BY name`);
  return rows.map(({ name }) => name);
}

it('runs down to an empty schema and back up to the same one', async () => {
  const before = await schemaObjects();
  expect(before).toContain('table service_requests');

  for (let i = 0; i < db.migrations.length; i++) await db.undoLastMigration();
  expect(await schemaObjects()).toEqual([]);

  const applied = await db.runMigrations();
  expect(applied).toHaveLength(db.migrations.length);
  expect(await schemaObjects()).toEqual(before);
});
