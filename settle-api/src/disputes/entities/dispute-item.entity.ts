import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum DisputeItemType {
  COLLECTION = 'collection',
  CHARGEOFF = 'chargeoff',
  LATE_PAYMENT = 'late_payment',
  PUBLIC_RECORD = 'public_record',
  MEDICAL = 'medical',
  INQUIRY = 'inquiry',
  PERSONAL_INFO = 'personal_info',
  OTHER = 'other',
}

export enum DisputeItemStatus {
  IDENTIFIED = 'identified',
  LETTER_READY = 'letter_ready',
  MAILED = 'mailed',
  INVESTIGATING = 'investigating',
  RESOLVED_DELETED = 'resolved_deleted',
  RESOLVED_VERIFIED = 'resolved_verified',
  RESOLVED_UPDATED = 'resolved_updated',
  NO_RESPONSE = 'no_response',
}

export enum DisputeStrategy {
  FACTUAL_DISPUTE = 'factual_dispute',
  GOODWILL = 'goodwill',
  PAY_FOR_DELETE = 'pay_for_delete',
}

@Entity('dispute_items')
export class DisputeItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'varchar', length: 255, name: 'furnisher_name' })
  furnisherName: string;

  @Column({ type: 'varchar', length: 4, nullable: true, name: 'account_last4' })
  accountLast4?: string;

  @Column({ type: 'enum', enum: DisputeItemType, name: 'item_type' })
  itemType: DisputeItemType;

  /** Bureaus reporting this item. Stored as JSON because bureau arrays are small and mutable. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  bureaus: string[];

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  balance?: number;

  @Column({ type: 'date', nullable: true, name: 'date_reported' })
  dateReported?: string;

  @Column({ type: 'date', nullable: true, name: 'date_opened' })
  dateOpened?: string;

  @Column({ type: 'date', nullable: true, name: 'last_payment_date' })
  lastPaymentDate?: string;

  @Column({ type: 'enum', enum: DisputeItemStatus, default: DisputeItemStatus.IDENTIFIED })
  @Index()
  status: DisputeItemStatus;

  @Column({ type: 'enum', enum: DisputeStrategy, default: DisputeStrategy.FACTUAL_DISPUTE })
  strategy: DisputeStrategy;

  /** Machine-readable reasons such as inaccurate, incomplete, unverifiable, outdated, never_mine. */
  @Column({ type: 'jsonb', default: () => "'[]'", name: 'reason_codes' })
  reasonCodes: string[];

  /** SI priority ranking — rule-based score (5-99) so users dispute the
   *  strongest/highest-impact items first. NULL for rows predating scoring. */
  @Column({ type: 'int', nullable: true, name: 'priority_score' })
  priorityScore?: number;

  @Column({ type: 'varchar', length: 10, nullable: true, name: 'priority_tier' })
  priorityTier?: 'high' | 'medium' | 'low';

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'priority_rationale' })
  priorityRationale?: string;

  /** Plain-English SI explanation of why this strategy was recommended. */
  @Column({ type: 'text', nullable: true, name: 'si_explanation' })
  siExplanation?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'uuid', nullable: true, name: 'source_import_id' })
  sourceImportId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
