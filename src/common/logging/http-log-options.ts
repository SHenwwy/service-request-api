import type { SerializedRequest, SerializedResponse } from 'pino';
import type { Options } from 'pino-http';
import type { Env } from '../../config/env.js';
import type { RequestWithId } from '../request-id/request-id.middleware.js';

export function httpLogOptions(level: Env['LOG_LEVEL']): Options {
  return {
    level,
    // Reuses the id that error responses return, so a report can be matched to its log lines.
    genReqId: (request) => (request as RequestWithId).id,
    // Headers are left out altogether, which keeps access tokens and cookies out of the logs.
    serializers: {
      req: ({ id, method, url, remoteAddress }: SerializedRequest) => ({
        id,
        method,
        url,
        remoteAddress,
      }),
      res: ({ statusCode }: SerializedResponse) => ({ statusCode }),
    },
    // A second net for objects logged elsewhere. TypeORM attaches query parameters to its errors.
    redact: ['password', '*.password', 'err.parameters'],
  };
}
