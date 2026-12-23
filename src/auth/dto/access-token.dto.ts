export class AccessTokenDto {
  accessToken!: string;
  tokenType!: 'Bearer';
  /** Lifetime in seconds. */
  expiresIn!: number;
}
