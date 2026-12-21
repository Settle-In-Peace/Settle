import { IsString, IsNumber, IsOptional, IsEnum, IsDateString } from 'class-validator';

export enum DebtType {
  CREDIT_CARD = 'credit_card',
  PERSONAL_LOAN = 'personal_loan',
  MEDICAL = 'medical',
  STUDENT_LOAN = 'student_loan',
  COLLECTIONS = 'collections',
  OTHER = 'other',
}

export class CreateDebtDto {
  @IsString()
  creditor!: string;

  @IsNumber()
  balance!: number;

  @IsOptional()
  @IsNumber()
  interestRate?: number;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsEnum(DebtType)
  @IsOptional()
  type?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}