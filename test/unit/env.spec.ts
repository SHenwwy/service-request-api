import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validateEnv } from '../../src/config/env.js';

const valid = { DATABASE_URL: 'postgres://user:pass@localhost:5432/app' };

describe('validateEnv', () => {
  it('applies defaults and converts numbers', () => {
    const env = validateEnv({ ...valid, PORT: '8080' });

    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('development');
    expect(env.DB_POOL_MAX).toBe(10);
  });

  it.each([
    ['a missing database URL', {}],
    ['a non-PostgreSQL database URL', { DATABASE_URL: 'mysql://localhost/app' }],
    ['a non-numeric port', { ...valid, PORT: 'http' }],
    ['an empty port', { ...valid, PORT: '' }],
    ['an unknown environment name', { ...valid, NODE_ENV: 'prod' }],
    ['a zero pool size', { ...valid, DB_POOL_MAX: '0' }],
  ])('rejects %s', (_case, source) => {
    expect(() => validateEnv(source)).toThrow(/Invalid environment/);
  });

  it('names the variable but never prints its value', () => {
    const attempt = () => validateEnv({ DATABASE_URL: 'mysql://root:hunter2@localhost/app' });

    expect(attempt).toThrow(/DATABASE_URL/);
    expect(attempt).not.toThrow(/hunter2/);
  });
});
