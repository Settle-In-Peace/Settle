import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ReferralStatus {
  /** Consumer clicked/registered but hasn't engaged tools yet */
  REGISTERED = 'registered',
  /** Imported a credit report or entered debts */
  DEBTS_TRACKED = 'debts_tracked',
  /** Generated at least one letter */
  LETTERS_SENT = 'letters_sent',
  /** Hit the credit-ready milestone — partner's cue to re-engage the sale */
  CREDIT_READY = 'credit_ready',
}

@Entity('referrals')
export class Referral {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'partner_id' })
  @Index()
  partnerId: string;

  /** The referred consumer's user account, linked at registration. */
  @Column({ type: 'uuid', name: 'consumer_user_id' })
  @Index()
  consumerUserId: string;

  /**
   * Consumer explicitly consented to milestone-level progress sharing with
   * the partner. Without this the partner sees only an anonymized count.
   */
  @Column({ type: 'boolean', default: false, name: 'consent_to_share' })
  consentToShare: boolean;

  /** When progress-sharing consent was most recently granted. */
  @Column({ type: 'timestamp', nullable: true, name: 'consent_granted_at' })
  consentGrantedAt?: Date | null;

  /** Revocation is explicit and auditable; revocation immediately hides rows. */
  @Column({ type: 'timestamp', nullable: true, name: 'consent_revoked_at' })
  consentRevokedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'consent_updated_at' })
  consentUpdatedAt?: Date | null;

  /** First name only — never full PII on the partner dashboard. */
  @Column({ type: 'varchar', length: 60, name: 'consumer_first_name', nullable: true })
  consumerFirstName?: string;

  @Column({
    type: 'enum',
    enum: ReferralStatus,
    default: ReferralStatus.REGISTERED,
  })
  status: ReferralStatus;

  @Column('jsonb', { nullable: true })
  milestones?: { status: string; at: string }[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
