import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('sales_reps')
export class SalesRep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Optional link once the rep has a platform login. */
  @Column({ type: 'uuid', name: 'user_id', nullable: true })
  @Index()
  userId?: string | null;

  /** Login email is the durable match for rep self-service access. */
  @Column({ type: 'varchar', length: 255 })
  @Index()
  email: string;

  @Column({ type: 'varchar', length: 24, unique: true, name: 'rep_code' })
  @Index()
  repCode: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
