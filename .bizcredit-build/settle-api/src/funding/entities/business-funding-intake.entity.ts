import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum BusinessAddressType {
  BUSINESS = 'business',
  RESIDENTIAL = 'residential',
  MIXED = 'mixed',
}

/** One editable business intake per user. The business-purpose attestation
 * timestamp is compliance evidence and is never rewritten once first recorded. */
@Entity('business_funding_intakes')
export class BusinessFundingIntake {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'legal_business_name', length: 180 })
  legalBusinessName: string;

  @Column({ length: 20 })
  ein: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType: string;

  @Column({ length: 2 })
  state: string;

  @Column({ name: 'months_in_business', type: 'int' })
  monthsInBusiness: number;

  @Column({ name: 'monthly_revenue_range', length: 40 })
  monthlyRevenueRange: string;

  @Column({ length: 100 })
  industry: string;

  @Column({ name: 'has_business_bank_account', type: 'boolean' })
  hasBusinessBankAccount: boolean;

  @Column({ name: 'business_address_type', type: 'varchar', length: 20 })
  businessAddressType: BusinessAddressType;

  /** Whole-dollar amount sought. */
  @Column({ name: 'amount_sought', type: 'int' })
  amountSought: number;

  @Column({ name: 'use_of_funds', type: 'text' })
  useOfFunds: string;

  @Column({ name: 'existing_business_credit_lines', type: 'text', nullable: true })
  existingBusinessCreditLines?: string | null;

  @Column({ name: 'business_purpose_attested_at', type: 'timestamp', nullable: true })
  businessPurposeAttestedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
