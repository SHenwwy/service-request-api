import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IsInt } from 'class-validator';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Public } from '../../src/auth/public.decorator.js';
import { createTestApp } from '../setup/test-app.js';

class ProbeDto {
  @IsInt()
  count!: number;
}

@Public()
@Controller('probe')
class ProbeController {
  constructor(private readonly db: DataSource) {}

  @Get('sql-error')
  sqlError() {
    return this.db.query('SELECT secret_column FROM users');
  }

  @Post()
  validated(@Body() body: ProbeDto) {
    return body;
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

let app: NestExpressApplication;

beforeAll(async () => {
  app = await createTestApp([ProbeController]);
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());

describe('error responses share one shape', () => {
  it('reports an unknown route', async () => {
    const response = await http().get('/nope?token=abc').expect(404);

    expect(response.body).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Route not found',
      path: '/nope',
      timestamp: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/) as string,
      requestId: expect.stringMatching(UUID) as string,
    });
    expect(response.headers['x-request-id']).toBe(
      (response.body as { requestId: string }).requestId,
    );
  });

  it('lists every validation problem and rejects unknown fields', async () => {
    const response = await http().post('/probe').send({ count: '1', extra: true }).expect(400);

    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: ['property extra should not exist', 'count must be an integer number'],
    });
  });

  it('reports malformed JSON as a client error', async () => {
    const response = await http()
      .post('/probe')
      .set('Content-Type', 'application/json')
      .send('{"count":')
      .expect(400);

    expect(response.body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST', path: '/probe' });
  });

  it('rejects an oversized body', async () => {
    const response = await http()
      .post('/probe')
      .send({ padding: 'x'.repeat(20_000) })
      .expect(413);

    expect(response.body).toMatchObject({ statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('rejects an oversized form body too', async () => {
    await http()
      .post('/probe')
      .type('form')
      .send({ padding: 'x'.repeat(20_000) })
      .expect(413);
  });

  it.each([400, 4_900])('survives JSON nested %i levels deep', async (depth) => {
    const response = await http()
      .post('/auth/login')
      .type('json')
      .send(`{"email":${'['.repeat(depth)}${']'.repeat(depth)}}`);

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
  });

  it('hides the cause of an unexpected failure', async () => {
    const response = await http().get('/probe/sql-error').expect(500);

    expect(response.body).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    });
    expect(response.text).not.toMatch(/secret_column|SELECT|stack/);
  });
});
