import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  MaxLength,
} from 'class-validator';
import { BusinessAddressType } from '../entities/business-funding-intake.entity';

export class BusinessIntakeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  legalBusinessName: string;

  @IsString()
  @Matches(/^\d{2}-?\d{7}$/, { message: 'EIN must be 9 digits (XX-XXXXXXX or XXXXXXXXX)' })
  ein: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  entityType: string;

  @IsString()
  @Length(2, 2)
  state: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1200)
  monthsInBusiness: number;

  @IsIn(['under_5k', '5k_10k', '10k_25k', '25k_50k', '50k_100k', '100k_plus'])
  monthlyRevenueRange: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  industry: string;

  @Type(() => Boolean)
  @IsBoolean()
  hasBusinessBankAccount: boolean;

  @IsIn([BusinessAddressType.BUSINESS, BusinessAddressType.RESIDENTIAL, BusinessAddressType.MIXED])
  businessAddressType: BusinessAddressType;

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(10000000)
  amountSought: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  useOfFunds: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  existingBusinessCreditLines?: string;

  /** Required affirmative business-purpose attestation. Must literally be true;
   * the server records the first attestation timestamp as compliance evidence. */
  @Type(() => Boolean)
  @IsBoolean()
  businessPurposeAttestation: boolean;
}
