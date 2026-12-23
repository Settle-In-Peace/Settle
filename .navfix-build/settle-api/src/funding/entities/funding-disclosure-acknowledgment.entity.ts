import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Append-only archive of the compensation disclosure a member acknowledged
 * before a lender handoff. Multiple rows are intentional: each handoff is
 * independently evidenced. */
@Entity('funding_disclosure_acknowledgments')
export class FundingDisclosureAcknowledgment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Index()
  @Column({ name: 'lender_id', type: 'uuid' })
  lenderId: string;

  @Column({ name: 'disclosure_text', type: 'text' })
  disclosureText: string;

  @Column({ name: 'disclosure_version', length: 30 })
  disclosureVersion: string;

  @CreateDateColumn({ name: 'acknowledged_at' })
  acknowledgedAt: Date;
}
