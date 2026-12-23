import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';

/** Plain SQL on purpose: fixtures and assertions must not depend on the code under test. */

export async function resetDatabase(db: DataSource): Promise<void> {
  await db.query('TRUNCATE users, providers, service_requests');
}

async function insertUser(db: DataSource, role: 'CUSTOMER' | 'PROVIDER'): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO users (id, email, password_hash, role) VALUES ($1, $2, $3, $4)', [
    id,
    `${id}@example.com`,
    'not-a-real-hash',
    role,
  ]);
  return id;
}

export function insertCustomer(db: DataSource): Promise<string> {
  return insertUser(db, 'CUSTOMER');
}

export async function insertProvider(
  db: DataSource,
  availability: 'AVAILABLE' | 'UNAVAILABLE' = 'AVAILABLE',
): Promise<string> {
  const id = await insertUser(db, 'PROVIDER');
  await db.query('INSERT INTO providers (user_id, availability) VALUES ($1, $2)', [
    id,
    availability,
  ]);
  return id;
}

export interface RequestRow {
  id: string;
  customer_id: string;
  provider_id: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export async function insertRequest(
  db: DataSource,
  customerId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const id = randomUUID();
  const row: Record<string, unknown> = {
    id,
    customer_id: customerId,
    status: 'PENDING',
    provider_id: null,
    pickup_latitude: 30.0444,
    pickup_longitude: 31.2357,
    destination_latitude: 29.9792,
    destination_longitude: 31.1342,
    ...overrides,
  };
  const columns = Object.keys(row);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  await db.query(
    `INSERT INTO service_requests (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
    Object.values(row),
  );
  return id;
}

export async function findRequest(db: DataSource, id: string): Promise<RequestRow> {
  const rows = await db.query<RequestRow[]>('SELECT * FROM service_requests WHERE id = $1', [id]);
  const row = rows[0];
  if (!row) throw new Error(`Request ${id} not found`);
  return row;
}
