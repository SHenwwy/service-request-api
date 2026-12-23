import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { requestId } from './common/request-id/request-id.middleware.js';

/** HTTP setup shared by main.ts and the tests, so tests exercise what production runs. */
export function configureApp(app: NestExpressApplication): void {
  // First, so that even a body parser failure carries a request id.
  app.use(requestId);
  app.use(helmet());
  app.useBodyParser('json', { limit: '10kb' });
  app.enableShutdownHooks();
}
