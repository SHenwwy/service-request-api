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
      JWT_SECRET: 'test-only-secret-with-enough-characters',
      JWT_TTL_SECONDS: '900',
      // High enough to stay out of the way. The rate limit has its own test.
      LOGIN_RATE_LIMIT_PER_MINUTE: '1000',
      LOG_LEVEL: 'silent',
    },
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts'],
    },
  },
});
