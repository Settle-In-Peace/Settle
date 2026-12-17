import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SprintMailLetterStatus {
  DRAFT = 'draft',
  PAID = 'paid',
  SUBMITTED = 'submitted',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}

@Entity('sprint_mail_letters')
export class SprintMailLetter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'order_id' })
  @Index()
  orderId: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'uuid', nullable: true, name: 'round_id' })
  @Index()
  roundId?: string;

  @Column({ type: 'uuid', nullable: true, name: 'dispute_letter_id' })
  @Index()
  disputeLetterId?: string;

  /** Snapshot of the letter content for standalone sends (no dispute-letter source exists). */
  @Column({ type: 'text', nullable: true, name: 'letter_body' })
  letterBody?: string;

  @Column({ type: 'uuid', nullable: true, name: 'item_id' })
  itemId?: string;

  @Column({ type: 'enum', enum: SprintMailLetterStatus, default: SprintMailLetterStatus.DRAFT })
  @Index()
  status: SprintMailLetterStatus;

  @Column({ type: 'varchar', length: 255, name: 'recipient_label' })
  recipientLabel: string;

  @Column({ type: 'jsonb', name: 'recipient_address' })
  recipientAddress: Record<string, string>;

  @Column({ type: 'jsonb', name: 'sender_address' })
  senderAddress: Record<string, string>;

  @Column({ type: 'varchar', length: 255, nullable: true, unique: true, name: 'lob_letter_id' })
  lobLetterId?: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'tracking_number' })
  @Index()
  trackingNumber?: string;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'tracking_url' })
  trackingUrl?: string;

  /** Configured estimated Lob print/mail cost for this letter in cents. */
  @Column({ type: 'int', nullable: true, name: 'cost_cents' })
  costCents?: number;

  /** Flat consumer price for this letter in cents. */
  @Column({ type: 'int', name: 'price_cents' })
  priceCents: number;

  /** Privacy-minimized tracking/event entries received from Lob webhooks. */
  @Column({ type: 'jsonb', default: () => "'[]'", name: 'tracking_events' })
  trackingEvents: Record<string, unknown>[];

  @Column({ type: 'text', nullable: true, name: 'failure_reason' })
  failureReason?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'submitted_at' })
  submittedAt?: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'delivered_at' })
  deliveredAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
