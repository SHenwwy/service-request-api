import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServiceRequests1797985100000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE service_request_status AS ENUM ('PENDING', 'ACCEPTED', 'COMPLETED', 'CANCELLED')`,
    );

    await queryRunner.query(`
      CREATE TABLE service_requests (
        id                    uuid                   NOT NULL DEFAULT gen_random_uuid(),
        customer_id           uuid                   NOT NULL,
        provider_id           uuid,
        status                service_request_status NOT NULL DEFAULT 'PENDING',
        pickup_latitude       double precision       NOT NULL,
        pickup_longitude      double precision       NOT NULL,
        destination_latitude  double precision       NOT NULL,
        destination_longitude double precision       NOT NULL,
        created_at            timestamptz            NOT NULL DEFAULT now(),
        updated_at            timestamptz            NOT NULL DEFAULT now(),
        CONSTRAINT pk_service_requests PRIMARY KEY (id),
        CONSTRAINT fk_service_requests_customer
          FOREIGN KEY (customer_id) REFERENCES users (id),
        CONSTRAINT fk_service_requests_provider
          FOREIGN KEY (provider_id) REFERENCES providers (user_id),
        CONSTRAINT ck_service_requests_pickup_latitude
          CHECK (pickup_latitude BETWEEN -90 AND 90),
        CONSTRAINT ck_service_requests_pickup_longitude
          CHECK (pickup_longitude BETWEEN -180 AND 180),
        CONSTRAINT ck_service_requests_destination_latitude
          CHECK (destination_latitude BETWEEN -90 AND 90),
        CONSTRAINT ck_service_requests_destination_longitude
          CHECK (destination_longitude BETWEEN -180 AND 180),
        CONSTRAINT ck_service_requests_status_provider
          CHECK ((status IN ('PENDING', 'CANCELLED')) = (provider_id IS NULL))
      )`);

    // The final guarantee that a provider holds at most one active request.
    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_service_requests_one_active_per_provider
        ON service_requests (provider_id) WHERE status = 'ACCEPTED'`);

    // One index per list query: a customer's requests, a provider's requests, the pending pool.
    await queryRunner.query(`
      CREATE INDEX ix_service_requests_customer
        ON service_requests (customer_id, created_at DESC, id DESC)`);
    await queryRunner.query(`
      CREATE INDEX ix_service_requests_provider
        ON service_requests (provider_id, created_at DESC, id DESC)
        WHERE provider_id IS NOT NULL`);
    await queryRunner.query(`
      CREATE INDEX ix_service_requests_pending
        ON service_requests (created_at DESC, id DESC) WHERE status = 'PENDING'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE service_requests`);
    await queryRunner.query(`DROP TYPE service_request_status`);
  }
}
