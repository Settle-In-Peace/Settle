import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ReportImportStatus {
  PARSED = 'parsed',
  CONFIRMED = 'confirmed',
  FAILED = 'failed',
}

export interface ParsedTradeline {
  creditor: string;
  accountType: string;
  balance: number | null;
  originalAmount: number | null;
  status: string | null;
  paymentStatus: string | null;
  accountNumberMasked: string | null;
  dateOpened: string | null;
  lastPaymentDate: string | null;
  monthlyPayment: number | null;
}

@Entity('report_imports')
export class ReportImport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'varchar', length: 50, default: 'unknown' })
  bureau: string;

  @Column({
    type: 'enum',
    enum: ReportImportStatus,
    default: ReportImportStatus.PARSED,
  })
  status: ReportImportStatus;

  /** Raw report text is never stored — parsed tradelines only (PII minimization). */
  @Column('jsonb')
  tradelines: ParsedTradeline[];

  /** Pass-2 bureau metadata: scores, personal-info variants per bureau,
   *  inquiries, per-bureau account summaries. Drives the tri-bureau
   *  comparison report UI. */
  @Column('jsonb', { nullable: true, name: 'bureau_data' })
  bureauData?: Record<string, unknown>;

  @Column({ type: 'int', name: 'source_chars' })
  sourceChars: number;

  @Column({ type: 'text', nullable: true })
  error?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'confirmed_at' })
  confirmedAt?: Date;

  @Column('jsonb', { nullable: true, name: 'confirm_result' })
  confirmResult?: { created: number; skipped: string[] };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
