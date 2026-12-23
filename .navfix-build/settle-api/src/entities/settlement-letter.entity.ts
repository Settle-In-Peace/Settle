import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export type SettlementLetterVariant = 'standard' | 'pay_for_delete';
export type SettlementStructure = 'lump_sum' | 'payment_plan';

@Entity('settlement_letters')
export class SettlementLetter {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId!: string;

  @Column({ type: 'uuid', name: 'debt_id' })
  debtId!: string;

  @Column({ type: 'varchar', length: 30 })
  variant!: SettlementLetterVariant;

  @Column({ type: 'varchar', length: 30 })
  structure!: SettlementStructure;

  @Column({ type: 'decimal', precision: 5, scale: 2, name: 'offer_percent' })
  offerPercent!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'offer_amount' })
  offerAmount!: number;

  @Column({ type: 'int', nullable: true, name: 'payment_plan_months' })
  paymentPlanMonths?: number;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'recipient_label' })
  recipientLabel?: string;

  @Column({ type: 'text' })
  body!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
