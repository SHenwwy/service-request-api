import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { createTestApp } from '../setup/test-app.js';

it('publishes the API documentation outside production only', async () => {
  const local = await createTestApp();
  const response = await request(local.getHttpServer()).get('/docs-json').expect(200);
  await local.close();
  expect(Object.keys((response.body as { paths: object }).paths).sort()).toEqual([
    '/auth/login',
    '/health',
    '/providers/me/availability',
    '/requests',
    '/requests/{id}',
    '/requests/{id}/accept',
    '/requests/{id}/cancel',
    '/requests/{id}/complete',
  ]);

  vi.stubEnv('NODE_ENV', 'production');
  const production = await createTestApp();
  await request(production.getHttpServer()).get('/docs-json').expect(404);
  await production.close();
  vi.unstubAllEnvs();
});
