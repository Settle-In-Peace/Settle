import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { MFSN_ENROLLMENT_PRODUCTS } from './start-enrollment.dto';
import type { MfsnEnrollmentProduct } from './start-enrollment.dto';

/**
 * POST /credit-bureau/enrollment/payment
 * Step 5 — attaches a card and bills the first period. A paid member counts
 * as an "Active" for affiliate commissions.
 */
export class EnrollmentPaymentDto {
  @IsString()
  correlationId: string;

  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @Matches(/^\d{13,19}$/, { message: 'cardNumber must be digits only' })
  cardNumber: string;

  @Matches(/^\d{3,4}$/, { message: 'cvv must be 3-4 digits' })
  cvv: string;

  @Matches(/^\d{5}(-?\d{4})?$/, { message: 'Invalid billing ZIP' })
  billingZip: string;

  @IsInt()
  @Min(1)
  @Max(12)
  expiryMonth: number;

  @IsInt()
  @Min(2024)
  expiryYear: number;

  /**
   * Vendor-documented billing frequencies: monthly, quarterly, halfyearly,
   * annually. `yearly` is NOT a documented value.
   */
  @IsIn(['monthly', 'quarterly', 'halfyearly', 'annually'])
  term: 'monthly' | 'quarterly' | 'halfyearly' | 'annually';

  /** Vendor schema: required boolean — `false` for a standard payment. */
  @IsBoolean()
  installment: boolean;

  @IsOptional()
  @IsIn(MFSN_ENROLLMENT_PRODUCTS)
  product?: MfsnEnrollmentProduct;
}

/**
 * Consumer payment body — same card fields as EnrollmentPaymentDto but NO
 * correlationId: the consumer controller reads it from the server-side
 * enrollment state, so the client never holds vendor identifiers.
 */
export class ConsumerPaymentDto {
  @Matches(/^\d{13,19}$/, { message: 'cardNumber must be digits only' })
  cardNumber: string;

  @Matches(/^\d{3,4}$/, { message: 'cvv must be 3-4 digits' })
  cvv: string;

  @Matches(/^\d{5}(-?\d{4})?$/, { message: 'Invalid billing ZIP' })
  billingZip: string;

  @IsInt()
  @Min(1)
  @Max(12)
  expiryMonth: number;

  @IsInt()
  @Min(2024)
  expiryYear: number;

  @IsIn(['monthly', 'quarterly', 'halfyearly', 'annually'])
  term: 'monthly' | 'quarterly' | 'halfyearly' | 'annually';

  @IsBoolean()
  installment: boolean;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;
}
