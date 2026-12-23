import type { UserRole } from '../users/user.entity.js';

/** The caller, as proven by the access token. */
export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}

export interface AccessTokenClaims {
  sub: string;
  role: UserRole;
}
