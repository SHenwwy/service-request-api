import { existsSync } from 'node:fs';
import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, Matches, Max, Min, validateSync } from 'class-validator';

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
}

export function validateEnv(source: NodeJS.ProcessEnv): Env {
  const env = plainToInstance(Env, source, { exposeDefaultValues: true });
  const problems = validateSync(env).flatMap(({ constraints }) => Object.values(constraints ?? {}));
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
