import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum DisputeRoundStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  COMPLETED = 'completed',
}

@Entity('dispute_rounds')
export class DisputeRound {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  @Column({ type: 'int', name: 'round_number' })
  roundNumber: number;

  @Column({ type: 'enum', enum: DisputeRoundStatus, default: DisputeRoundStatus.DRAFT })
  status: DisputeRoundStatus;

  @Column({ type: 'timestamp', nullable: true, name: 'sent_at' })
  sentAt?: Date;

  /** FCRA 30-day investigation period plus a five-day mail allowance. */
  @Column({ type: 'timestamp', nullable: true, name: 'response_deadline' })
  responseDeadline?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
