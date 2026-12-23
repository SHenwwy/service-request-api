import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnv } from '../config/env.js';
import { dataSourceOptions } from './data-source-options.js';
import { seed } from './seed.js';

const env = loadEnv();
const db = await new DataSource(dataSourceOptions(env)).initialize();
try {
  await seed(db, env.NODE_ENV);
  console.log('Seed complete');
} finally {
  await db.destroy();
}
