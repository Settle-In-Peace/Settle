import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

/** One consumer-logged entry in a negotiation's timeline: an offer the
 *  consumer made, a counter-offer they received, or a free-text note. */
export type SettlementEventKind = 'offer_made' | 'counter_received' | 'note';

@Entity('settlement_events')
export class SettlementEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'uuid', name: 'negotiation_id' })
  negotiationId!: string;

  @Column({ type: 'varchar', length: 30 })
  kind!: SettlementEventKind;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  amount?: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  percent?: number;

  /** How the consumer communicated: letter, phone, email, portal, sprint_mail. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  channel?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'date', name: 'event_date' })
  eventDate!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
