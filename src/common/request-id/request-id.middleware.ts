import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RequestWithId extends Request {
  id: string;
}

/** Always generated here: a caller-supplied id could forge or confuse log entries. */
export function requestId(request: Request, response: Response, next: NextFunction): void {
  const id = randomUUID();
  (request as RequestWithId).id = id;
  response.setHeader('X-Request-Id', id);
  next();
}
