import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnv } from '../config/env.js';
import { dataSourceOptions } from './data-source-options.js';

/** Entry point for the TypeORM CLI (see the migration scripts in package.json). */
export default new DataSource(dataSourceOptions(loadEnv()));
