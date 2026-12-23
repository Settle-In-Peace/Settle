import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

@Entity('user_specialty_bureaus')
@Unique(['userId', 'bureau'])
export class UserSpecialtyBureau {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  bureau: string;

  @Column({ default: false })
  frozen: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  disclosureRequestedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  disclosureReceivedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  disputeSentAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  notes: string | null;

  @UpdateDateColumn()
  updatedAt: Date;
}
