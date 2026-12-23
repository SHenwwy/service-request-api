import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiException } from '../common/errors/api-exception.js';
import { Env } from '../config/env.js';
import { UsersService } from '../users/users.service.js';
import type { AccessTokenClaims } from './authenticated-user.js';
import type { AccessTokenDto } from './dto/access-token.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import { hashPassword, verifyPassword } from './passwords.js';

@Injectable()
export class AuthService {
  /** Verified against when the email is unknown, so both failures take about the same time. */
  private readonly decoyHash = hashPassword(randomUUID());

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly env: Env,
  ) {}

  async login({ email, password }: LoginDto): Promise<AccessTokenDto> {
    const user = await this.users.findByEmail(email);
    const matches = await verifyPassword(user?.passwordHash ?? (await this.decoyHash), password);
    if (!user || !matches) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect',
      );
    }

    const claims: AccessTokenClaims = { sub: user.id, role: user.role };
    return {
      accessToken: await this.jwt.signAsync(claims),
      tokenType: 'Bearer',
      expiresIn: this.env.JWT_TTL_SECONDS,
    };
  }
}
