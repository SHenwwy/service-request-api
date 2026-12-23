import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { requestId } from './common/request-id/request-id.middleware.js';
import { Env } from './config/env.js';

/** Fits every real body. Also too small for JSON nested deeply enough to exhaust the stack. */
const BODY_LIMIT = '1kb';

/** HTTP setup shared by main.ts and the tests, so tests exercise what production runs. */
export function configureApp(app: NestExpressApplication): void {
  // First, so that even a body parser failure carries a request id.
  app.use(requestId);
  app.use(helmet());
  app.useBodyParser('json', { limit: BODY_LIMIT });
  app.useBodyParser('urlencoded', { limit: BODY_LIMIT, extended: false });
  app.enableShutdownHooks();
  if (app.get(Env).NODE_ENV !== 'production') {
    serveDocs(app);
  }
}

function serveDocs(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Service Request API')
    .setDescription('Customers create service requests; available providers accept them.')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
}
