import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('card_clicks')
export class CardClick {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ nullable: true })
  offerId: string | null;

  @Index()
  @Column({ nullable: true })
  lenderId: string | null;

  @Index()
  @Column({ nullable: true })
  userId: string | null;

  /** 'apply' = issuer/provider application link, 'prequal' = soft-pull prequalification, 'visit' = non-application partner offer. */
  @Column({ type: 'varchar', default: 'apply' })
  kind: string;

  @CreateDateColumn()
  createdAt: Date;
}
