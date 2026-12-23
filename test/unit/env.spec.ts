import { readFileSync } from 'node:fs';
import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_JWT_SECRET, validateEnv } from '../../src/config/env.js';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/app',
  JWT_SECRET: 'a-secret-of-at-least-thirty-two-characters',
};

describe('validateEnv', () => {
  it('applies defaults and converts numbers', () => {
    const env = validateEnv({ ...valid, PORT: '8080' });

    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('development');
    expect(env.DB_POOL_MAX).toBe(10);
  });

  it.each([
    ['a missing database URL', {}],
    ['a non-PostgreSQL database URL', { ...valid, DATABASE_URL: 'mysql://localhost/app' }],
    ['a non-numeric port', { ...valid, PORT: 'http' }],
    ['an empty port', { ...valid, PORT: '' }],
    ['an unknown environment name', { ...valid, NODE_ENV: 'prod' }],
    ['a zero pool size', { ...valid, DB_POOL_MAX: '0' }],
  ])('rejects %s', (_case, source) => {
    expect(() => validateEnv(source)).toThrow(/Invalid environment/);
  });

  it('names the variable but never prints its value', () => {
    const attempt = () =>
      validateEnv({ ...valid, DATABASE_URL: 'mysql://root:hunter2@localhost/app' });

    expect(attempt).toThrow(/DATABASE_URL/);
    expect(attempt).not.toThrow(/hunter2/);
  });
});

describe('JWT_SECRET', () => {
  const production = { ...valid, NODE_ENV: 'production' };

  it('is required and must be long enough for HS256', () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'x'.repeat(31) })).toThrow(/JWT_SECRET/);
  });

  it('may not be the published example in production', () => {
    expect(() => validateEnv({ ...production, JWT_SECRET: EXAMPLE_JWT_SECRET })).toThrow(/example/);
    expect(() => validateEnv({ ...production, JWT_SECRET: 'x'.repeat(32) })).not.toThrow();
  });

  it('matches the value published in .env.example and compose.yaml', () => {
    expect(readFileSync('.env.example', 'utf8')).toContain(`JWT_SECRET=${EXAMPLE_JWT_SECRET}\n`);
    expect(readFileSync('compose.yaml', 'utf8')).toContain(`JWT_SECRET: ${EXAMPLE_JWT_SECRET}\n`);
  });
});
