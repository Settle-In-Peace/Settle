import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true, length: 255 })
  email!: string;

  @Column({ name: 'password', type: 'varchar', length: 255, nullable: true })
  password!: string; // Bcrypt hashed

  // Valid roles: 'customer', 'provider', 'admin'
  @Column({ type: 'varchar', length: 50, default: 'customer', nullable: true })
  role?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  firstName?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  lastName?: string;

  @Column({ length: 20, nullable: true })
  phone?: string;

  // Email verification
  @Column({ name: 'email_verified', type: 'boolean', default: false, nullable: true })
  emailVerified?: boolean;

  @Column({ name: 'email_verification_token', nullable: true })
  emailVerificationToken?: string;

  @Column({ name: 'email_verification_expires', type: 'timestamp', nullable: true })
  emailVerificationExpires?: Date;

  // Phone verification
  @Column({ name: 'phone_verified', type: 'boolean', default: false, nullable: true })
  phoneVerified?: boolean;

  @Column({ name: 'phone_verified_at', type: 'timestamp', nullable: true })
  phoneVerifiedAt?: Date;

  @Column({ name: 'phone_otp_code', length: 10, nullable: true, select: false })
  phoneOtpCode?: string;

  @Column({ name: 'phone_otp_expires', type: 'timestamp', nullable: true })
  phoneOtpExpires?: Date;

  @Column({ name: 'phone_otp_attempts', type: 'int', default: 0, nullable: true })
  phoneOtpAttempts?: number;

  // Notification preferences
  @Column({ name: 'date_of_birth', type: 'date', nullable: true })
  dateOfBirth?: Date;

  // Self-reported credit-bureau freeze state: {equifax?, experian?, transunion?} booleans.
  @Column({ name: 'bureau_freezes', type: 'jsonb', nullable: true })
  bureauFreezes?: Record<string, boolean>;

  @Column({ name: 'email_notifications', type: 'boolean', default: true, nullable: true })
  emailNotifications?: boolean;

  @Column({ name: 'sms_notifications', type: 'boolean', default: false, nullable: true })
  smsNotifications?: boolean;

  // Passkey / WebAuthn fields
  @Column({ name: 'passkey_credential_id', nullable: true })
  passkeyCredentialId?: string;

  @Column({ name: 'passkey_public_key', type: 'bytea', nullable: true })
  passkeyPublicKey?: Buffer;

  @Column({ name: 'passkey_counter', type: 'int', default: 0, nullable: true })
  passkeyCounter?: number;

  @Column({ name: 'passkey_transports', type: 'text', nullable: true })
  passkeyTransports?: string; // JSON array stored as text

  @Column({ name: 'passkey_verified_at', type: 'timestamp', nullable: true })
  passkeyVerifiedAt?: Date;

  // OTP via email fields
  @Column({ name: 'otp_code', length: 10, nullable: true, select: false })
  otpCode?: string;

  @Column({ name: 'otp_expires', type: 'timestamp', nullable: true })
  otpExpires?: Date;

  @Column({ name: 'otp_attempts', type: 'int', default: 0, nullable: true })
  otpAttempts?: number;

  // Security fields
  @Column({ name: 'failed_login_attempts', type: 'int', default: 0, nullable: true })
  failedLoginAttempts?: number;

  @Column({ name: 'last_failed_login_at', type: 'timestamp', nullable: true })
  lastFailedLoginAt?: Date;

  @Column({ name: 'lockout_expires_at', type: 'timestamp', nullable: true })
  lockoutExpiresAt?: Date;

  @Column({ name: 'account_locked', type: 'boolean', default: false, nullable: true })
  accountLocked?: boolean;

  @Column({ name: 'last_password_change_at', type: 'timestamp', nullable: true })
  lastPasswordChangeAt?: Date;

  @Column({ name: 'deleted_at', type: 'timestamp', nullable: true })
  deletedAt?: Date;

  // Password reset
  @Column({ name: 'reset_token', length: 255, nullable: true, select: false })
  resetToken?: string;

  @Column({ name: 'reset_token_expires', type: 'timestamp', nullable: true })
  resetTokenExpires?: Date;

  // VIP membership tier — hand-granted by admin in Phase 1; billing is decoupled.
  @Column({ name: 'vip_tier', type: 'varchar', length: 20, nullable: true })
  vipTier?: string | null;

  // Coaching subscription billing ($49/month)
  @Column({ name: 'stripe_customer_id', length: 255, nullable: true })
  stripeCustomerId?: string;

  @Column({ name: 'stripe_subscription_id', length: 255, nullable: true })
  stripeSubscriptionId?: string;

  @Column({ name: 'coaching_subscription_status', length: 50, nullable: true })
  coachingSubscriptionStatus?: string; // active, past_due, canceled, trialing

  @Column({ name: 'coaching_current_period_end', type: 'timestamp', nullable: true })
  coachingCurrentPeriodEnd?: Date;

  @Column({ name: 'coaching_cancel_at_period_end', type: 'boolean', default: false, nullable: true })
  coachingCancelAtPeriodEnd?: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
