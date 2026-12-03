import {
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  ValidateNested,
  ArrayMinSize,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ParseReportDto {
  /** Plain text extracted from the credit-report PDF (client-side). */
  @IsString()
  @MaxLength(200_000)
  text!: string;

  @IsOptional()
  @IsString()
  bureauHint?: string;
}

export class ConfirmTradelineDto {
  @IsString()
  creditor!: string;

  @IsString()
  accountType!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  balance?: number | null;

  @IsOptional()
  @IsNumber()
  originalAmount?: number | null;

  @IsOptional()
  @IsString()
  status?: string | null;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ConfirmImportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ConfirmTradelineDto)
  tradelines!: ConfirmTradelineDto[];
}
