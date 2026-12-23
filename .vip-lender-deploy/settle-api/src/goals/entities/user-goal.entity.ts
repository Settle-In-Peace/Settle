import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * User-stated credit-fixing intent — the single most valuable qualification
 * signal in the credit-adjacent lead economy, and genuinely useful for
 * tailoring SI guidance (a 6-month homebuyer's playbook differs from a
 * business-funding seeker's). User value first: the goal powers the
 * suggestions engine; partner routing rides on data already serving them.
 */
@Entity('user_goals')
export class UserGoal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index({ unique: true })
  userId: string;

  /** home_purchase | home_refi | auto | business_funding | lower_rates | rent | rebuild | other */
  @Column({ type: 'varchar', length: 40 })
  goal: string;

  /** asap | 3-6 | 6-12 | improving — timeline separates a $5 lead from a $50 one. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  timeline?: string;

  /** Mortgage and insurance leads are state-licensed — worthless without geography. */
  @Column({ type: 'varchar', length: 2, nullable: true })
  state?: string;

  /** Uncoerced, separately-logged partner-contact consent. NEVER a condition
   *  of service — TCPA treats coerced consent as no consent at all. */
  @Column({ type: 'boolean', default: false, name: 'partner_contact_consent' })
  partnerContactConsent: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
