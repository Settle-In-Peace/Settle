import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum DisputeLetterType {
  FCRA611 = 'fcra611',
  MOV = 'mov',
  ESCALATION = 'escalation',
  GOODWILL = 'goodwill',
  PAY_FOR_DELETE = 'pay_for_delete',
}

@Entity('dispute_letters')
export class DisputeLetter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'uuid', name: 'item_id' })
  @Index()
  itemId: string;

  @Column({ type: 'uuid', name: 'round_id' })
  @Index()
  roundId: string;

  /** Null for furnisher-directed goodwill and pay-for-delete letters. */
  @Column({ type: 'varchar', length: 30, nullable: true })
  bureau?: string;

  @Column({ type: 'enum', enum: DisputeLetterType, name: 'letter_type' })
  letterType: DisputeLetterType;

  @Column({ type: 'text' })
  body: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
