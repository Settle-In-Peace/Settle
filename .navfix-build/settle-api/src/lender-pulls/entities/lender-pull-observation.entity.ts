import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * One anonymized observation of a lender pulling a specific bureau.
 * NEVER stores a user id — these rows are aggregate statistics only.
 */
@Entity('lender_pull_observations')
export class LenderPullObservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Creditor name exactly as printed on the inquiry. */
  @Column({ type: 'varchar', length: 255, name: 'creditor_raw' })
  creditorRaw: string;

  /** Normalized canonical lender slug, e.g. 'jpmorgan-chase'. */
  @Column({ type: 'varchar', length: 120, name: 'creditor_key' })
  @Index()
  creditorKey: string;

  @Column({ type: 'varchar', length: 20 })
  bureau: 'equifax' | 'experian' | 'transunion';

  /** Consumer state at inquiry time, best-effort from the report's current address. */
  @Column({ type: 'varchar', length: 2, nullable: true })
  state?: string;

  @Column({ type: 'date', nullable: true, name: 'inquiry_date' })
  inquiryDate?: string;

  @Column({ type: 'varchar', length: 30 })
  source: 'report_import' | 'seed' | 'user_feedback';

  /** sha256(importId|creditor|bureau|date) — dedupe without storing user linkage. */
  @Column({ type: 'varchar', length: 64, nullable: true, name: 'provenance_hash' })
  provenanceHash?: string;

  @Column({ type: 'varchar', length: 10, default: 'low' })
  confidence: 'low' | 'medium' | 'high';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
