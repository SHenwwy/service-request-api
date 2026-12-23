import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersAndProviders1797985000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE user_role AS ENUM ('CUSTOMER', 'PROVIDER')`);
    await queryRunner.query(
      `CREATE TYPE provider_availability AS ENUM ('AVAILABLE', 'UNAVAILABLE')`,
    );

    await queryRunner.query(`
      CREATE TABLE users (
        id            uuid        NOT NULL DEFAULT gen_random_uuid(),
        email         text        NOT NULL,
        password_hash text        NOT NULL,
        role          user_role   NOT NULL,
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT pk_users PRIMARY KEY (id)
      )`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email))`);

    await queryRunner.query(`
      CREATE TABLE providers (
        user_id      uuid                  NOT NULL,
        availability provider_availability NOT NULL DEFAULT 'UNAVAILABLE',
        created_at   timestamptz           NOT NULL DEFAULT now(),
        updated_at   timestamptz           NOT NULL DEFAULT now(),
        CONSTRAINT pk_providers PRIMARY KEY (user_id),
        CONSTRAINT fk_providers_user FOREIGN KEY (user_id) REFERENCES users (id)
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE providers`);
    await queryRunner.query(`DROP TABLE users`);
    await queryRunner.query(`DROP TYPE provider_availability`);
    await queryRunner.query(`DROP TYPE user_role`);
  }
}
