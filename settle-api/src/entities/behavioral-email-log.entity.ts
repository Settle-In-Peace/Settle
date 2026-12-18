import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type BehavioralTriggerKind = 'stall_nudge' | 'reengagement' | 'milestone_congrats';

export type BehavioralEmailStatus = 'sent' | 'failed';

/**
 * Append-only send log for event-driven behavioral trigger emails.
 * One row per send attempt. Dedupe/throttle rules are enforced by queries
 * over this table (see behavioral-triggers service):
 *  - stall_nudge / milestone_congrats: at most one 'sent' row per user ever
 *  - reengagement: at most one 'sent' row per user per rolling 30 days
 *  - retries bounded: fewer than MAX_ATTEMPTS total rows per (user, trigger[, window])
 */
@Entity('behavioral_email_logs')
export class BehavioralEmailLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'varchar', length: 40 })
  trigger: BehavioralTriggerKind;

  @Column({ type: 'varchar', length: 20 })
  status: BehavioralEmailStatus;

  @Column({ type: 'text', nullable: true })
  error?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
