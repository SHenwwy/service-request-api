import { randomUUID } from 'node:crypto';
import { Controller, Get } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CurrentUser } from '../../src/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../../src/auth/authenticated-user.js';
import { Roles } from '../../src/auth/roles.decorator.js';
import { SEED_PASSWORD, seed } from '../../src/database/seed.js';
import { UserRole } from '../../src/users/user.entity.js';
import { resetDatabase } from '../setup/fixtures.js';
import { createTestApp } from '../setup/test-app.js';

@Controller('probe')
class ProbeController {
  /** No decorator at all: the default must be "authenticated only". */
  @Get()
  whoAmI(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @Get('providers-only')
  @Roles(UserRole.Provider)
  providersOnly() {
    return { ok: true };
  }
}

const CUSTOMER = 'customer1@example.com';

let app: NestExpressApplication;

beforeAll(async () => {
  app = await createTestApp([ProbeController]);
  await resetDatabase(app.get(DataSource));
  await seed(app.get(DataSource), 'test');
});
afterAll(() => app.close());

const login = (email: string, password: string, target = app) =>
  request(target.getHttpServer()).post('/auth/login').send({ email, password });

const probe = (authorization?: string, path = '/probe') => {
  const call = request(app.getHttpServer()).get(path);
  return authorization === undefined ? call : call.set('Authorization', authorization);
};

describe('POST /auth/login', () => {
  it('returns a short-lived bearer token and nothing about the user', async () => {
    const response = await login(CUSTOMER, SEED_PASSWORD).expect(200);

    expect(response.body).toEqual({
      accessToken: expect.any(String) as string,
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    const { accessToken } = response.body as { accessToken: string };
    const { iat, ...claims } = app.get(JwtService).decode<{ iat: number }>(accessToken);
    expect(claims).toEqual({
      sub: '10000000-0000-4000-8000-000000000001',
      role: 'CUSTOMER',
      exp: iat + 900,
    });
  });

  it('ignores the letter case of the email', async () => {
    await login('Customer1@Example.COM', SEED_PASSWORD).expect(200);
  });

  it('answers an unknown email exactly like a wrong password', async () => {
    const wrongPassword = await login(CUSTOMER, 'wrong').expect(401);
    const unknownEmail = await login('nobody@example.com', 'wrong').expect(401);

    const stable = ({ code, message }: { code: string; message: string }) => ({ code, message });
    expect(stable(unknownEmail.body as never)).toEqual(stable(wrongPassword.body as never));
    expect(wrongPassword.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('spends the hashing time on unknown emails too', async () => {
    const fastest = async (email: string) => {
      const samples: number[] = [];
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        await login(email, 'wrong').expect(401);
        samples.push(performance.now() - start);
      }
      return Math.min(...samples);
    };

    // Skipping the hash would be roughly ten times faster, so half is a wide safety margin.
    expect(await fastest('nobody@example.com')).toBeGreaterThan((await fastest(CUSTOMER)) / 2);
  });

  it.each([
    ['a missing password', { email: CUSTOMER }],
    ['a malformed email', { email: 'nope', password: 'x' }],
    ['a non-string password', { email: CUSTOMER, password: { $ne: '' } }],
    ['an unbounded password', { email: CUSTOMER, password: 'x'.repeat(129) }],
  ])('rejects %s', async (_case, body) => {
    const response = await request(app.getHttpServer()).post('/auth/login').send(body).expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});

describe('login rate limit', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('blocks further attempts, correct password or not', async () => {
    vi.stubEnv('LOGIN_RATE_LIMIT_PER_MINUTE', '3');
    const limited = await createTestApp();
    try {
      for (let i = 0; i < 3; i++) await login(CUSTOMER, 'wrong', limited).expect(401);

      const blocked = await login(CUSTOMER, SEED_PASSWORD, limited).expect(429);
      expect(blocked.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
      expect(blocked.headers['retry-after']).toBeDefined();
    } finally {
      await limited.close();
    }
  });
});

describe('access tokens', () => {
  const claims = { sub: randomUUID(), role: UserRole.Customer };
  const sign = (options = {}, payload: object = claims) =>
    `Bearer ${app.get(JwtService).sign(payload, options)}`;

  it('identifies the caller on a route with no access decorator', async () => {
    const response = await probe(sign()).expect(200);
    expect(response.body).toEqual({ id: claims.sub, role: 'CUSTOMER' });
  });

  it.each<[string, () => string | undefined]>([
    ['no token', () => undefined],
    ['another scheme', () => 'Basic Y3VzdG9tZXI6cGFzcw=='],
    ['garbage', () => 'Bearer not.a.token'],
    ['an expired token', () => sign({ expiresIn: -1 })],
    ['a token signed with another secret', () => sign({ secret: 'z'.repeat(40) })],
    ['a token using another algorithm', () => sign({ algorithm: 'HS512' })],
    [
      'an unsigned token',
      () => {
        const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
        return `Bearer ${part({ alg: 'none', typ: 'JWT' })}.${part(claims)}.`;
      },
    ],
  ])('rejects %s', async (_case, authorization) => {
    const response = await probe(authorization()).expect(401);
    expect(response.body).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('separates a wrong role (403) from a missing login (401)', async () => {
    const path = '/probe/providers-only';
    await probe(undefined, path).expect(401);
    const response = await probe(sign(), path).expect(403);
    expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
    await probe(sign({}, { ...claims, role: UserRole.Provider }), path).expect(200);
  });
});
