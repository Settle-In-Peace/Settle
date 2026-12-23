import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * close_flow_events — append-only funnel log for the shared close-flow
 * module. One row per observable step: intake → checkout_issued →
 * pay_clicked → checkout_returned | session_expired → paid. `event` is
 * varchar (not a pg enum) so new stages never need an ALTER TYPE.
 * Nurture-email checkout clicks are unobservable (the link goes straight
 * to Stripe) — they only appear here via checkout_returned/session_expired/
 * paid, which is why the funnel endpoint reports distinct seqs per stage.
 */
@Entity('close_flow_events')
export class CloseFlowEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 32 })
  @Index()
  site: string;

  /** nurture_sequences.id — nullable for events with no sequence context. */
  @Column({ name: 'seq_id', type: 'uuid', nullable: true })
  @Index()
  seqId?: string;

  @Column({ name: 'lead_ref', type: 'varchar', length: 128, nullable: true })
  leadRef?: string;

  @Column({ type: 'varchar', length: 40 })
  @Index()
  event: string;

  @Column({ type: 'jsonb', nullable: true })
  meta?: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
