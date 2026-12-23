import { type Params, PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import type { Options } from 'pino-http';
import { expect, it } from 'vitest';
import { createTestApp } from '../setup/test-app.js';

it('uses the log options that leave out headers and passwords', async () => {
  const app = await createTestApp();
  const { redact, serializers } = app.get<Params>(PARAMS_PROVIDER_TOKEN).pinoHttp as Options;
  await app.close();

  expect(redact).toContain('*.password');
  expect(serializers?.req?.({ id: '1', headers: { authorization: 'secret' } })).not.toHaveProperty(
    'headers',
  );
});
