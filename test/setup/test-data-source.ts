import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnv } from '../../src/config/env.js';
import { dataSourceOptions } from '../../src/database/data-source-options.js';

/** A database connection without the application, for schema-level tests. */
export function connectTestDatabase(): Promise<DataSource> {
  return new DataSource(dataSourceOptions(loadEnv())).initialize();
}
