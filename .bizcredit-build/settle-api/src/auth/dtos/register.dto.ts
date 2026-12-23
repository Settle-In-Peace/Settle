import { IsEmail, IsNotEmpty, MinLength, IsOptional, IsBoolean, IsString, MaxLength, Matches, ValidateIf } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsNotEmpty()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/, {
    message: 'Password must contain uppercase, lowercase, number, and special character',
  })
  password: string;

  @IsOptional()
  firstName?: string;

  @IsOptional()
  lastName?: string;

  // Phone is OPTIONAL at signup (progressive collection — required later only
  // for phone-relevant actions like SMS alerts). When present it must be valid;
  // TCPA/verification copy stays attached wherever the field is collected.
  // ValidateIf (not IsOptional): class-validator >=0.14 only skips null/
  // undefined — the web form submits '' for a blank phone, which must also
  // skip validation. Verified live: empty-string phone was rejected 400.
  @ValidateIf((o, v) => v !== undefined && v !== null && v !== '')
  @Matches(/^\+?[0-9][0-9\s().-]{6,19}$/, {
    message: 'Phone number must include a country code and contain only valid phone characters',
  })
  phone?: string;

  @IsOptional()
  @IsBoolean()
  smsConsent?: boolean;

  @IsOptional()
  @IsBoolean()
  tosAccepted?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  tosConsentVersion?: string;

  /** Optional consumer refer-a-friend attribution captured from ?ref=. */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  referralCode?: string;

  /** Exact click row when the browser recorded one before registration. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  referralClickId?: string;

  /**
   * Partner (SIP-XXXXXX) attribution captured when the consumer arrived via a
   * /r/:code referral link. Separate system from consumer refer-a-friend codes
   * above — never mixed. Attach is best-effort and never blocks registration.
   */
  // NOTE: intentionally no format validation — a malformed attribution hint
  // must never block account creation with a 400. The service treats anything
  // that doesn't exactly match an active partner code as a no-op.
  @IsOptional()
  @IsString()
  @MaxLength(24)
  partnerReferralCode?: string;
}