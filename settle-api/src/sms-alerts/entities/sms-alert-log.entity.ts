import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Append-style delivery/dedupe ledger for transactional SMS alerts. The unique
 * dedupe key is the primary defense against double-texting a user.
 */
@Entity('sms_alert_logs')
@Unique(['dedupeKey'])
export class SmsAlertLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  /** round_sent, deadline_t5, deadline_t1, outcome_nudge, opt_out, manual_disable. */
  @Column({ type: 'varchar', length: 40 })
  type: string;

  @Column({ type: 'varchar', length: 255, name: 'dedupe_key' })
  dedupeKey: string;

  @Column({ type: 'timestamp', name: 'sent_at', nullable: true })
  sentAt?: Date;

  @Column({ type: 'varchar', length: 255, name: 'telnyx_message_id', nullable: true })
  telnyxMessageId?: string;

  /** sending, sent, failed, received. */
  @Column({ type: 'varchar', length: 20, default: 'sending' })
  status: string;

  @Column({ type: 'text', nullable: true })
  error?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
