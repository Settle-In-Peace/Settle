import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Partner visibility subscription — flat monthly software subscription that
 * unlocks the partner boomerang-pipeline dashboard (referral progress,
 * alerts, stats). LEGAL INVARIANT: flat-rate only — the price never depends
 * on referral counts, conversions, or consumer outcomes (CROA/TSR posture:
 * this is software access, never a per-referral fee on regulated services).
 */
@Entity('partner_subscriptions')
export class PartnerSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index({ unique: true })
  userId: string;

  /** Stripe billing state: pending_checkout | active | trialing | past_due | canceled | ... */
  @Column({ type: 'varchar', length: 40, default: 'pending_checkout' })
  status: string;

  @Column({ type: 'varchar', length: 120, nullable: true, name: 'stripe_subscription_id' })
  stripeSubscriptionId?: string;

  @Column({ type: 'timestamptz', nullable: true, name: 'current_period_end' })
  currentPeriodEnd?: Date;

  @Column({ type: 'timestamptz', nullable: true, name: 'subscribed_at' })
  subscribedAt?: Date;

  @Column({ type: 'timestamptz', nullable: true, name: 'canceled_at' })
  canceledAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
