import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ApiException } from '../common/errors/api-exception.js';
import type { AccessTokenClaims, AuthenticatedUser } from './authenticated-user.js';
import { IS_PUBLIC } from './public.decorator.js';

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { sub, role } = await this.verify(request.headers.authorization);
    request.user = { id: sub, role };
    return true;
  }

  private async verify(authorization = ''): Promise<AccessTokenClaims> {
    const [scheme, token] = authorization.split(' ');
    try {
      if (scheme !== 'Bearer' || !token) throw new Error('No bearer token');
      return await this.jwt.verifyAsync<AccessTokenClaims>(token);
    } catch {
      // One answer for every cause: why a token failed only helps someone probing with forged ones.
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'A valid access token is required',
      );
    }
  }
}
