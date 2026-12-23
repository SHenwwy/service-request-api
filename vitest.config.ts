import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    globalSetup: ['test/setup/global-setup.ts'],
    // Integration files share one database, so they run one after another.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgres://postgres:postgres@localhost:5433/service_requests_test',
      // Large enough for the concurrency suite to hold real parallel transactions.
      DB_POOL_MAX: '30',
    },
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts'],
    },
  },
});
