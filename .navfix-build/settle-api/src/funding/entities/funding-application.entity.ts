import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum FundingApplicationStatus {
  MATCHED = 'matched',
  APPLIED = 'applied',
  APPROVED = 'approved',
  FUNDED = 'funded',
  DECLINED = 'declined',
}

/** Per-user/per-lender outcome pipeline. Phase 1 transitions are manual admin
 * updates from lender reports after the tracked handoff creates the matched row. */
@Entity('funding_applications')
export class FundingApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Index()
  @Column({ name: 'lender_id', type: 'uuid' })
  lenderId: string;

  @Index({ unique: true })
  @Column({ name: 'user_lender_key', length: 80, unique: true })
  userLenderKey: string;

  @Column({ type: 'varchar', length: 20, default: FundingApplicationStatus.MATCHED })
  status: FundingApplicationStatus;

  @Column({ name: 'admin_notes', type: 'text', nullable: true })
  adminNotes?: string | null;

  @Column({ name: 'matched_at', type: 'timestamp', nullable: true })
  matchedAt?: Date | null;

  @Column({ name: 'applied_at', type: 'timestamp', nullable: true })
  appliedAt?: Date | null;

  @Column({ name: 'approved_at', type: 'timestamp', nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'funded_at', type: 'timestamp', nullable: true })
  fundedAt?: Date | null;

  @Column({ name: 'declined_at', type: 'timestamp', nullable: true })
  declinedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
