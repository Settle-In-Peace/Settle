import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

/**
 * Consumer-managed negotiation state for one tracked debt. The consumer is
 * always the actor — these statuses describe what the consumer has done and
 * received, never anything this software does on their behalf.
 */
export type SettlementNegotiationStatus =
  | 'not_started'
  | 'offer_drafted'
  | 'offer_sent'
  | 'awaiting_response'
  | 'counter_received'
  | 'agreement_in_writing'
  | 'settled'
  | 'declined'
  | 'stalled';

@Entity('settlement_negotiations')
export class SettlementNegotiation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'uuid', name: 'debt_id' })
  debtId!: string;

  @Column({ type: 'varchar', length: 40, default: 'not_started' })
  status!: SettlementNegotiationStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
