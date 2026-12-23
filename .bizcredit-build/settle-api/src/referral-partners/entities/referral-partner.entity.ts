import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PartnerVertical {
  AUTO_DEALER = 'auto_dealer',
  REAL_ESTATE = 'real_estate',
  MORTGAGE = 'mortgage',
  LOAN_OFFICER = 'loan_officer',
  ATTORNEY = 'attorney',
  LANDLORD = 'landlord',
  LENDER = 'lender',
  INSURANCE = 'insurance',
  HOME_IMPROVEMENT = 'home_improvement',
  CREDIT_UNION = 'credit_union',
  TAX_PREP = 'tax_prep',
  OTHER = 'other',
}

@Entity('referral_partners')
export class ReferralPartner {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** The partner's platform user account (they log in like any user). */
  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'varchar', length: 160, name: 'business_name' })
  businessName: string;

  @Column({
    type: 'enum',
    enum: PartnerVertical,
    default: PartnerVertical.OTHER,
  })
  vertical: PartnerVertical;

  @Column({ type: 'varchar', length: 120, name: 'contact_name', nullable: true })
  contactName?: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  website?: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  city?: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  state?: string;

  @Column({ type: 'varchar', length: 24, unique: true, name: 'referral_code' })
  @Index()
  referralCode: string;

  /** Sales-rep attribution for the flat-rate partner SaaS subscription sale. */
  @Column({ type: 'varchar', length: 24, name: 'recruiting_rep_code', nullable: true })
  @Index()
  recruitingRepCode?: string | null;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: string;

  /** Rolling 24h throttle for transactional milestone notification email. */
  @Column({ type: 'timestamp', name: 'last_milestone_email_at', nullable: true })
  lastMilestoneEmailAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
