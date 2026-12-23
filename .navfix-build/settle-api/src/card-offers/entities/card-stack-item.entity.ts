import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export enum StackItemStatus {
  QUEUED = 'queued',
  APPLIED = 'applied',
  APPROVED = 'approved',
  DECLINED = 'declined',
  SKIPPED = 'skipped',
}

@Entity('card_stack_items')
@Unique(['userId', 'offerId'])
export class CardStackItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  userId: string;

  @Index()
  @Column()
  offerId: string;

  @Column({ type: 'varchar', default: StackItemStatus.QUEUED })
  status: StackItemStatus;

  /** User-facing ordering inside the stack (0-based). */
  @Column({ type: 'int', default: 0 })
  position: number;

  /** When the sequencing plan says to apply — null = now. */
  @Column({ type: 'date', nullable: true })
  plannedDate: string | null;

  @CreateDateColumn()
  addedAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
