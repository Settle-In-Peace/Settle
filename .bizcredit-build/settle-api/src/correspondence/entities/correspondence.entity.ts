import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum CorrespondenceType {
  COLLECTION_DEMAND = 'collection_demand',
  BUREAU_RESPONSE = 'bureau_response',
  VALIDATION_NOTICE = 'validation_notice',
  SETTLEMENT_OFFER = 'settlement_offer',
  LAWSUIT = 'lawsuit',
  TAX_FORM = 'tax_form',
  ACCOUNT_STATEMENT = 'account_statement',
  OTHER = 'other',
}

/**
 * A creditor/bureau/collector letter the user uploaded for SI analysis.
 * Privacy posture matches report-import: only extracted text-derived data
 * is stored — never the image or PDF itself.
 */
@Entity('correspondence')
export class Correspondence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'enum', enum: CorrespondenceType })
  type: CorrespondenceType;

  /** Sender as printed — e.g. 'Bank of America', 'Midland Credit Management'. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  sender?: string;

  /** original_creditor | third_party_collector | bureau | court | unknown */
  @Column({ type: 'varchar', length: 40, default: 'unknown', name: 'sender_kind' })
  senderKind: string;

  @Column({ type: 'varchar', length: 4, nullable: true, name: 'account_last4' })
  accountLast4?: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true, name: 'amount_demanded' })
  amountDemanded?: number;

  /** Any deadline printed in the letter, ISO date string. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  deadline?: string;

  /** Structured SI analysis JSON — classification detail, options, guardrails. */
  @Column({ type: 'jsonb' })
  analysis: Record<string, unknown>;

  /** Draft response letter text when one was generated — user reviews before any use. */
  @Column({ type: 'text', nullable: true, name: 'draft_response' })
  draftResponse?: string;

  /** Linked dispute item when the account last-4 matched the inventory. */
  @Column({ type: 'uuid', nullable: true, name: 'dispute_item_id' })
  disputeItemId?: string;

  @Column({ type: 'int', name: 'source_chars' })
  sourceChars: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
