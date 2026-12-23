import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Coarse, consumer-consented progress events shareable with a referral
 * partner. Deliberately milestone-only: no scores, balances, creditor names,
 * account identifiers, report contents, or outcome promises ever belong here.
 */
export enum ReferralMilestoneType {
  REPORT_IMPORTED = 'report_imported',
  MONITORING_ENROLLED = 'monitoring_enrolled',
  DISPUTE_ROUND_SENT = 'dispute_round_sent',
  DISPUTE_ROUND_COMPLETED = 'dispute_round_completed',
  ITEMS_DELETED = 'items_deleted',
}

@Entity('referral_milestones')
export class ReferralMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'uuid', name: 'partner_id' })
  @Index()
  partnerId: string;

  @Column({ type: 'uuid', name: 'referral_id' })
  @Index()
  referralId: string;

  @Column({ type: 'enum', enum: ReferralMilestoneType })
  type: ReferralMilestoneType;

  /**
   * Whitelisted aggregate metadata only (roundNumber / totalDeleted). Never
   * store financial amounts, scores, bureau items, names, or notes here.
   */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  metadata: Record<string, number>;

  @CreateDateColumn({ name: 'created_at' })
  @Index()
  createdAt: Date;
}
