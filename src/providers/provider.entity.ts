import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export enum ProviderAvailability {
  Available = 'AVAILABLE',
  Unavailable = 'UNAVAILABLE',
}

@Entity('providers')
export class Provider {
  @PrimaryColumn('uuid', { name: 'user_id' })
  userId!: string;

  @Column('enum', {
    enum: ProviderAvailability,
    enumName: 'provider_availability',
    default: ProviderAvailability.Unavailable,
  })
  availability!: ProviderAvailability;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
