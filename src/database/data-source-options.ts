import { Logger } from '@nestjs/common';
import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../config/env.js';
import { Provider } from '../providers/provider.entity.js';
import { ServiceRequest } from '../service-requests/service-request.entity.js';
import { User } from '../users/user.entity.js';
import { CreateUsersAndProviders1797985000000 } from './migrations/1797985000000-create-users-and-providers.js';
import { CreateServiceRequests1797985100000 } from './migrations/1797985100000-create-service-requests.js';

/** Shared by the application, the migration CLI and the seed, so they cannot drift apart. */
export function dataSourceOptions(env: Env): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    poolSize: env.DB_POOL_MAX,
    // Without a limit, connecting to a database that does not answer hangs instead of failing.
    connectTimeoutMS: 5_000,
    // TypeORM drops these errors while its own logging is off.
    poolErrorHandler: (error: Error) => {
      new Logger('PostgreSQL').error({ err: error }, 'Idle connection failed');
    },
    // Listed explicitly rather than by glob, so src (tests) and dist (runtime) behave the same.
    entities: [User, Provider, ServiceRequest],
    migrations: [CreateUsersAndProviders1797985000000, CreateServiceRequests1797985100000],
    // The schema is owned by migrations. TypeORM must never change it on its own.
    synchronize: false,
    // By default TypeORM would also install uuid-ossp on connect. gen_random_uuid() is built in.
    uuidExtension: 'pgcrypto',
    installExtensions: false,
  };
}
