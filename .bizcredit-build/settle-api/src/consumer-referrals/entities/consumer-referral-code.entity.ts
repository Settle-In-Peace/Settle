import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Stable one-per-member refer-a-friend code. */
@Entity('consumer_referral_codes')
export class ConsumerReferralCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id', unique: true })
  @Index()
  userId: string;

  @Column({ type: 'varchar', length: 16, name: 'referral_code', unique: true })
  @Index()
  referralCode: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
