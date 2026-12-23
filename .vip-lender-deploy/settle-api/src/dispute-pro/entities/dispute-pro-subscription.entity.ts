import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Dispute Pro — flat monthly software subscription unlocking ongoing
 * dispute-campaign features (round 2+ escalation letters, unlimited
 * correspondence analysis, tracking depth). Consumer-directed software:
 * the core first-round self-print dispute flow stays free, and no fee is
 * ever contingent on bureau outcomes.
 */
@Entity('dispute_pro_subscriptions')
export class DisputeProSubscription {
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

  @Column({ type: 'timestamptz', nullable: true, name: 'subscribed_at' })
  subscribedAt?: Date;

  @Column({ type: 'timestamptz', nullable: true, name: 'canceled_at' })
  canceledAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
