import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum RepCommissionType {
  SIGNUP_BOUNTY = 'signup_bounty',
  SUBSCRIPTION = 'subscription',
}

export enum RepCommissionStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  PAID = 'paid',
}

/**
 * Attribution ledger for flat-rate partner SaaS subscription sales only.
 * Amounts are populated by billing/admin workflows; this table must never be
 * used for per-consumer-referral or outcome-contingent compensation.
 */
@Entity('rep_commissions')
export class RepCommission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'rep_id' })
  @Index()
  repId: string;

  @Column({ type: 'uuid', name: 'partner_id' })
  @Index()
  partnerId: string;

  @Column({ type: 'enum', enum: RepCommissionType })
  type: RepCommissionType;

  @Column({ type: 'int', name: 'amount_cents', default: 0 })
  amountCents: number;

  @Column({ type: 'enum', enum: RepCommissionStatus, default: RepCommissionStatus.PENDING })
  status: RepCommissionStatus;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
