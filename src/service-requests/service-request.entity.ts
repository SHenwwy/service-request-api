import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum RequestStatus {
  Pending = 'PENDING',
  Accepted = 'ACCEPTED',
  Completed = 'COMPLETED',
  Cancelled = 'CANCELLED',
}

/** Partial unique index on provider_id where status is ACCEPTED. Created by the migration. */
export const ONE_ACTIVE_REQUEST_PER_PROVIDER = 'uq_service_requests_one_active_per_provider';

@Entity('service_requests')
export class ServiceRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid', { name: 'customer_id' })
  customerId!: string;

  @Column('uuid', { name: 'provider_id', nullable: true })
  providerId!: string | null;

  @Column('enum', {
    enum: RequestStatus,
    enumName: 'service_request_status',
    default: RequestStatus.Pending,
  })
  status!: RequestStatus;

  @Column('double precision', { name: 'pickup_latitude' })
  pickupLatitude!: number;

  @Column('double precision', { name: 'pickup_longitude' })
  pickupLongitude!: number;

  @Column('double precision', { name: 'destination_latitude' })
  destinationLatitude!: number;

  @Column('double precision', { name: 'destination_longitude' })
  destinationLongitude!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
