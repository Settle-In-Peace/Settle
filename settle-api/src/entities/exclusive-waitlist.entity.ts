import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

/**
 * A firm's registered interest in a taken City Exclusive. Notification on
 * lapse is one-shot per entry — the firm still purchases through the normal
 * flat-rate checkout; the waitlist is demand capture, never a lead meter.
 */
@Entity('directory_exclusive_waitlist')
export class ExclusiveWaitlistEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'provider_id' })
  providerId!: string;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 120 })
  city!: string;

  @Index()
  @Column({ type: 'varchar', length: 120, name: 'city_normalized' })
  cityNormalized!: string;

  @Column({ type: 'timestamp', nullable: true, name: 'notified_at' })
  notifiedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
