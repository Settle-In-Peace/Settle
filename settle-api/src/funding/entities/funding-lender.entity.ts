import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum FundingProductType {
  BUSINESS_CARD = 'business_card',
  LINE_OF_CREDIT = 'line_of_credit',
  TERM_LOAN = 'term_loan',
  SBA_ADJACENT = 'sba_adjacent',
}

export enum FundingCompensationModel {
  LENDER_PAID_FLAT = 'lender_paid_flat',
  LENDER_PAID_PCT = 'lender_paid_pct',
  FALLBACK_SUCCESS_FEE = 'fallback_success_fee',
}

/** Admin-curated business funding partner catalog. Rows default inactive:
 * nothing is presented to members until the owner explicitly activates it. */
@Entity('funding_lenders')
export class FundingLender {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ length: 180 })
  name: string;

  @Column({ name: 'product_types', type: 'jsonb', default: () => "'[]'" })
  productTypes: FundingProductType[];

  @Column({ name: 'min_credit_score', type: 'int', nullable: true })
  minCreditScore?: number | null;

  @Column({ name: 'min_time_in_business_months', type: 'int', nullable: true })
  minTimeInBusinessMonths?: number | null;

  /** Monthly revenue floor in whole dollars. */
  @Column({ name: 'min_monthly_revenue', type: 'int', nullable: true })
  minMonthlyRevenue?: number | null;

  @Column({ name: 'compensation_model', type: 'varchar', length: 40 })
  compensationModel: FundingCompensationModel;

  /** Link pattern may contain {applicationId}, {lenderId}, and {userId}. */
  @Column({ name: 'referral_link_pattern', type: 'text', nullable: true })
  referralLinkPattern?: string | null;

  @Column({ name: 'rep_contact', type: 'jsonb', nullable: true })
  repContact?: { name?: string; email?: string; phone?: string; notes?: string } | null;

  @Column({ name: 'vetting_notes', type: 'text', nullable: true })
  vettingNotes?: string | null;

  @Column({ type: 'boolean', default: false })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
