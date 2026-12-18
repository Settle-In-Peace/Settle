import { IsEmail, IsNotEmpty, MinLength, IsOptional, IsBoolean, IsString, MaxLength, Matches } from 'class-validator';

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
  @IsOptional()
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
}