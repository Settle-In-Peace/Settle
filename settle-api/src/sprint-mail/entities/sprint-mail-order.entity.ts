import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SprintMailOrderStatus {
  DRAFT = 'draft',
  PAID = 'paid',
  SUBMITTED = 'submitted',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}

@Entity('sprint_mail_orders')
export class SprintMailOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'uuid', nullable: true, name: 'round_id' })
  @Index()
  roundId?: string;

  @Column({ type: 'enum', enum: SprintMailOrderStatus, default: SprintMailOrderStatus.DRAFT })
  @Index()
  status: SprintMailOrderStatus;

  @Column({ type: 'int', name: 'letter_count' })
  letterCount: number;

  /** Total charged to the consumer in cents. */
  @Column({ type: 'int', name: 'price_cents' })
  priceCents: number;

  /** Configured estimated print/mail cost in cents, stored for margin reconciliation. */
  @Column({ type: 'int', nullable: true, name: 'cost_cents' })
  costCents?: number;

  @Column({ type: 'varchar', length: 3, default: 'usd' })
  currency: string;

  /** What this order carries: dispute-round packets or standalone letters (specialty bureaus, furnishers). */
  @Column({ type: 'varchar', length: 40, default: 'dispute_round', name: 'source_type' })
  sourceType: string;

  @Column({ type: 'varchar', length: 255, nullable: true, unique: true, name: 'stripe_checkout_session_id' })
  stripeCheckoutSessionId?: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'stripe_payment_intent_id' })
  stripePaymentIntentId?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'paid_at' })
  paidAt?: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'submitted_at' })
  submittedAt?: Date;

  @Column({ type: 'text', nullable: true, name: 'failure_reason' })
  failureReason?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
