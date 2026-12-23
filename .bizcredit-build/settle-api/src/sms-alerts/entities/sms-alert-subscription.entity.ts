import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Consumer-paid SMS dispute-alert add-on. `status` mirrors the Stripe
 * subscription lifecycle when present; `alertsEnabled` is the TCPA/service
 * entitlement switch and is turned off permanently by STOP or manual disable.
 */
@Entity('sms_alert_subscriptions')
@Unique(['userId'])
export class SmsAlertSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'varchar', length: 255, name: 'stripe_subscription_id', nullable: true })
  @Index()
  stripeSubscriptionId?: string;

  /** pending_checkout, active, trialing, past_due, canceled, opted_out, disabled. */
  @Column({ type: 'varchar', length: 30, default: 'pending_checkout' })
  status: string;

  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'timestamp', name: 'consent_at', nullable: true })
  consentAt?: Date;

  @Column({ type: 'varchar', length: 80, name: 'consent_ip', nullable: true })
  consentIp?: string;

  @Column({ type: 'text', name: 'consent_text', nullable: true })
  consentText?: string;

  @Column({ type: 'boolean', name: 'alerts_enabled', default: false })
  alertsEnabled: boolean;

  @Column({ type: 'timestamp', name: 'opted_out_at', nullable: true })
  optedOutAt?: Date;

  @Column({ type: 'varchar', length: 40, name: 'opt_out_keyword', nullable: true })
  optOutKeyword?: string;

  /** STOP means the consumer cannot receive the paid service; billing follow-up is manual for now. */
  @Column({ type: 'boolean', name: 'billing_review_needed', default: false })
  billingReviewNeeded: boolean;

  @Column({ type: 'timestamp', name: 'started_at', nullable: true })
  startedAt?: Date;

  @Column({ type: 'timestamp', name: 'canceled_at', nullable: true })
  canceledAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
