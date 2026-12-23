import 'reflect-metadata';
import { createServer } from 'node:http';
import { Writable } from 'node:stream';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { expect, it } from 'vitest';
import { httpLogOptions } from '../../src/common/logging/http-log-options.js';

function captureLogs() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  return { stream, text: () => lines.join('') };
}

it('logs a request without its credentials', async () => {
  const { stream, text } = captureLogs();
  const log = pinoHttp(httpLogOptions('info'), stream);
  const server = createServer((req, res) => {
    log(req, res);
    res.end();
  });

  await request(server)
    .get('/requests')
    .set('Authorization', 'Bearer secret-token')
    .set('Cookie', 'session=secret-cookie');

  expect(text()).toContain('"url":"/requests"');
  expect(text()).not.toMatch(/secret-token|secret-cookie/);
});

it('removes passwords and query parameters from logged objects', () => {
  const { stream, text } = captureLogs();
  const logger = pino(httpLogOptions('info'), stream);

  logger.info({ body: { email: 'a@example.com', password: 'secret-password' } });
  logger.error({ err: Object.assign(new Error('boom'), { parameters: ['secret-hash'] }) });

  expect(text()).toContain('boom');
  expect(text()).not.toMatch(/secret-password|secret-hash/);
});
