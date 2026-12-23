import { existsSync } from 'node:fs';
import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsString, Matches, Max, Min, MinLength, validateSync } from 'class-validator';

/** Published in .env.example and compose.yaml, so it protects nothing outside a local machine. */
export const EXAMPLE_JWT_SECRET = 'local-development-secret-do-not-deploy';

/** Validated settings. The class doubles as its own injection token. */
export class Env {
  @IsIn(['development', 'test', 'production'])
  readonly NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  readonly PORT: number = 3000;

  @Matches(/^postgres(ql)?:\/\/\S+$/, { message: 'DATABASE_URL must be a postgres:// URL' })
  readonly DATABASE_URL!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  readonly DB_POOL_MAX: number = 10;

  // HS256 needs a key at least as long as its 256-bit output.
  @IsString()
  @MinLength(32)
  readonly JWT_SECRET!: string;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(86_400)
  readonly JWT_TTL_SECONDS: number = 900;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly LOGIN_RATE_LIMIT_PER_MINUTE: number = 10;

  @IsIn(['debug', 'info', 'warn', 'error', 'silent'])
  readonly LOG_LEVEL: 'debug' | 'info' | 'warn' | 'error' | 'silent' = 'info';
}

export function validateEnv(source: NodeJS.ProcessEnv): Env {
  const env = plainToInstance(Env, source, { exposeDefaultValues: true });
  const problems = validateSync(env).flatMap(({ constraints }) => Object.values(constraints ?? {}));
  if (env.NODE_ENV === 'production' && env.JWT_SECRET === EXAMPLE_JWT_SECRET) {
    problems.push('JWT_SECRET is still the published example value');
  }
  if (problems.length > 0) {
    // Values are left out on purpose: the database URL contains a password.
    throw new Error(`Invalid environment:\n- ${problems.join('\n- ')}`);
  }
  return env;
}

/** Real environment variables win over the optional .env file. */
export function loadEnv(): Env {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  return validateEnv(process.env);
}
