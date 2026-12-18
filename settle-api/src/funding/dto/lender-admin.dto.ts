import { Type } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  FundingCompensationModel,
  FundingProductType,
} from '../entities/funding-lender.entity';
import { FundingApplicationStatus } from '../entities/funding-application.entity';

const PRODUCT_TYPES = Object.values(FundingProductType);
const COMPENSATION_MODELS = Object.values(FundingCompensationModel);

export class LenderAdminDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  name: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsIn(PRODUCT_TYPES, { each: true })
  productTypes: FundingProductType[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(300)
  @Max(850)
  minCreditScore?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1200)
  minTimeInBusinessMonths?: number;

  /** Monthly revenue floor in whole dollars. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000000)
  minMonthlyRevenue?: number;

  @IsIn(COMPENSATION_MODELS)
  compensationModel: FundingCompensationModel;

  @IsOptional()
  @IsString()
  referralLinkPattern?: string;

  @IsOptional()
  repContact?: { name?: string; email?: string; phone?: string; notes?: string };

  @IsOptional()
  @IsString()
  vettingNotes?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  active?: boolean;
}

export class UpdateLenderAdminDto extends PartialType(LenderAdminDto) {}

export class UpdateFundingApplicationDto {
  @IsIn(['matched', 'applied', 'approved', 'funded', 'declined'])
  status: FundingApplicationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNotes?: string;
}

export class VipFlagDto {
  @Type(() => Boolean)
  @IsBoolean()
  vip: boolean;
}
