import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../config/env.js';

/** Shared by the application, the migration CLI and the seed, so they cannot drift apart. */
export function dataSourceOptions(env: Env): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    poolSize: env.DB_POOL_MAX,
    synchronize: false,
  };
}
