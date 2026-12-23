import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, it } from 'vitest';
import { createTestApp } from '../setup/test-app.js';

let app: NestExpressApplication;

beforeAll(async () => {
  app = await createTestApp();
});
afterAll(() => app.close());

it('reports ok while the database answers, and 503 once it does not', async () => {
  await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });

  await app.get(DataSource).destroy();
  await request(app.getHttpServer()).get('/health').expect(503);

  await app.get(DataSource).initialize();
});
