import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

/** HTTP setup shared by main.ts and the tests, so tests exercise what production runs. */
export function configureApp(app: NestExpressApplication): void {
  app.use(helmet());
  app.enableShutdownHooks();
}
