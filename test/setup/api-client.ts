import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request, { type Test } from 'supertest';
import { UserRole } from '../../src/users/user.entity.js';

export interface ApiClient {
  get(path: string): Test;
  post(path: string, body?: object): Test;
  patch(path: string, body: object): Test;
}

/** Signs a token directly. The login route has its own tests and would add hashing to every call. */
function clientFor(app: NestExpressApplication, sub: string, role: UserRole): ApiClient {
  const http = request(app.getHttpServer());
  const authorization = `Bearer ${app.get(JwtService).sign({ sub, role })}`;
  return {
    get: (path) => http.get(path).set('Authorization', authorization),
    post: (path, body) => http.post(path).set('Authorization', authorization).send(body),
    patch: (path, body) => http.patch(path).set('Authorization', authorization).send(body),
  };
}

export const asCustomer = (app: NestExpressApplication, id: string) =>
  clientFor(app, id, UserRole.Customer);
export const asProvider = (app: NestExpressApplication, id: string) =>
  clientFor(app, id, UserRole.Provider);
