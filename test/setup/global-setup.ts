import { Client } from 'pg';
import type { TestProject } from 'vitest/node';
import { testDatabaseName } from './test-database.js';

/** Creates the test database on first use, so a clean clone needs no manual step. */
export default async function setup(project: TestProject): Promise<void> {
  const databaseUrl = project.config.env.DATABASE_URL ?? '';
  const name = testDatabaseName(databaseUrl);

  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.href });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(name)}`);
    }
  } finally {
    await admin.end();
  }
}
