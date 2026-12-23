import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum ConsumerReferralStatus {
  CLICKED = 'clicked',
  SIGNED_UP = 'signed_up',
  ACTIVATED = 'activated',
}

/**
 * One row per referred-link click/signup conversion. referralCode is indexed
 * rather than row-unique because a successful member can refer many people;
 * code ownership uniqueness lives in consumer_referral_codes.
 */
@Entity('consumer_referrals')
export class ConsumerReferral {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'referrer_user_id' })
  @Index()
  referrerUserId: string;

  @Column({ type: 'varchar', length: 16, name: 'referral_code' })
  @Index()
  referralCode: string;

  @Column({ type: 'uuid', name: 'referred_user_id', nullable: true })
  @Index()
  referredUserId?: string | null;

  @Column({ type: 'enum', enum: ConsumerReferralStatus, default: ConsumerReferralStatus.CLICKED })
  status: ConsumerReferralStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ type: 'timestamp', name: 'activated_at', nullable: true })
  activatedAt?: Date | null;
}
