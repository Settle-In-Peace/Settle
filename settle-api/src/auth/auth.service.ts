import { Injectable, UnauthorizedException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { User } from '../entities/user.entity';
import { Provider } from '../entities/provider.entity';
import { ConsentLog, ConsentType, ConsentMethod } from '../entities/consent-log.entity';
import { RegisterDto } from './dtos/register.dto';
import { ForgotPasswordDto } from './dtos/forgot-password.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { VerifyEmailDto } from './dtos/verify-email.dto';
import { UpdateProfileDto } from './dtos/update-profile.dto';
import { ActivitiesService } from '../activities/activities.service';
import { EmailService } from '../email/email.service';
import { TelnyxService } from './telnyx.service';
import { RefreshToken } from '../entities/refresh-token.entity';
import { WebAuthnService } from '../webauthn/webauthn.service';
import { ConsumerReferralsService } from '../consumer-referrals/consumer-referrals.service';
import { ReferralPartnersService } from '../referral-partners/referral-partners.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Provider)
    private providersRepository: Repository<Provider>,
    @InjectRepository(RefreshToken)
    private refreshTokensRepository: Repository<RefreshToken>,
    @InjectRepository(ConsentLog)
    private consentLogsRepository: Repository<ConsentLog>,
    private jwtService: JwtService,
    private activitiesService: ActivitiesService,
    private emailService: EmailService,
    private telnyxService: TelnyxService,
    private webAuthnService: WebAuthnService,
    private consumerReferralsService: ConsumerReferralsService,
    private referralPartnersService: ReferralPartnersService,
  ) {}

  async validateUser(email: string, password: string): Promise<any> {
    // Check regular users first
    const user = await this.usersRepository.findOne({ where: { email } });
    if (user && user.password) {
      if (user.deletedAt) {
        return null;
      }
      if (user.lockoutExpiresAt && user.lockoutExpiresAt > new Date()) {
        throw new ForbiddenException('Account is temporarily locked. Please try again in 15 minutes.');
      }
      if (user.accountLocked || user.failedLoginAttempts || user.lockoutExpiresAt) {
        await this.usersRepository.update(user.id, {
          accountLocked: false,
          failedLoginAttempts: 0,
          lockoutExpiresAt: null,
        });
      }

      try {
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (isPasswordValid) {
          await this.usersRepository.update(user.id, {
            accountLocked: false,
            failedLoginAttempts: 0,
            lockoutExpiresAt: null,
          });
          const { password: _, ...result } = user;
          return result;
        }
        await this.recordFailedLogin(user);
      } catch {
        await this.recordFailedLogin(user);
      }
    }

    // Check providers (the email might belong to a provider, not a user)
    const provider = await this.providersRepository.findOne({ where: { email } });
    if (provider && provider.password) {
      try {
        const isPasswordValid = await bcrypt.compare(password, provider.password);
        if (isPasswordValid) {
          const { password: _, ...result } = provider;
          return {
            ...result,
            role: 'provider',
            firstName: provider.companyName,
            lastName: '',
            phone: provider.phone || '',
          };
        }
      } catch {
        // Invalid hash
      }
    }

    return null;
  }

  private async generateTokens(
    user: any,
    reqInfo?: { ipAddress?: string; userAgent?: string },
    tokenContext?: { amr?: string[] },
  ) {
    const sessionId = crypto.randomUUID();
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role || 'customer',
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      amr: tokenContext?.amr?.length ? tokenContext.amr : ['pwd'],
      sid: sessionId,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '1h',
      secret: process.env.JWT_SECRET,
      algorithm: 'HS256',
    });

    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: '7d',
      secret: process.env.JWT_REFRESH_SECRET,
      algorithm: 'HS256',
    });

    // Store refresh token hash for session management
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const refreshTokenRecord = this.refreshTokensRepository.create({
      id: sessionId,
      userId: user.id,
      tokenHash,
      ipAddress: reqInfo?.ipAddress,
      userAgent: reqInfo?.userAgent,
    });
    await this.refreshTokensRepository.save(refreshTokenRecord);

    return { accessToken, refreshToken, expiresIn: 60 * 60 }; // 1 hour in seconds
  }

  // Public method for passkey login (called from WebAuthnController)
  async generateTokensForUser(user: any, reqInfo?: { ipAddress?: string; userAgent?: string }) {
    return this.generateTokens(user, reqInfo);
  }

  async login(user: any, reqInfo?: { ipAddress?: string; userAgent?: string }) {
    // Email verification is progressive rather than a login wall: customers
    // receive tokens immediately, while sensitive/regulated routes enforce
    // verification through JwtAuthGuard + @RequiresVerifiedEmail(). Keep the
    // OTP email flowing so a returning unverified user has a fresh code, but
    // never make authentication wait on the mail provider.
    if (user.role !== 'provider' && !user.emailVerified) {
      this.sendEmailOtp(user.email).catch((err) =>
        this.logger.warn(`Login OTP send failed for ${user.email}: ${err instanceof Error ? err.message : err}`),
      );
    }

    const tokens = await this.generateTokens(user, reqInfo);

    // Log login activity (skip for providers — they don't have an activities table row)
    if (user.role !== 'provider') {
      try {
        await this.activitiesService.createActivity(
          user.id,
          'login',
          'User logged in',
          { email: user.email }
        );
      } catch {
        // Activity logging is non-critical
      }
    }

    return {
      success: true,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user: {
        id: user.id,
        email: user.email,
        role: user.role || 'customer',
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        emailVerified: user.emailVerified ?? false,
        phoneVerified: user.phoneVerified ?? false,
        phoneVerifiedAt: user.phoneVerifiedAt,
        createdAt: user.createdAt,
      },
    };
  }

  /** Passwordless sign-in via a verified WebAuthn assertion. */
  async loginViaPasskey(userId: string, reqInfo?: { ipAddress?: string; userAgent?: string }) {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Invalid passkey');
    }
    const tokens = await this.generateTokens(user, reqInfo);
    if (user.role !== 'provider') {
      try {
        await this.activitiesService.createActivity(user.id, 'login', 'User logged in with passkey', { email: user.email });
      } catch {
        // Activity logging is non-critical
      }
    }
    return {
      success: true,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user: {
        id: user.id,
        email: user.email,
        role: user.role || 'customer',
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        emailVerified: user.emailVerified ?? false,
        phoneVerified: user.phoneVerified ?? false,
        phoneVerifiedAt: user.phoneVerifiedAt,
        createdAt: user.createdAt,
      },
    };
  }

  async refreshToken(refreshToken: string, reqInfo?: { ipAddress?: string; userAgent?: string }) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
        algorithms: ['HS256'],
      });

      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      const storedToken = await this.refreshTokensRepository.findOne({
        where: { tokenHash, userId: payload.sub },
      });

      if (!storedToken || storedToken.revokedAt) {
        throw new UnauthorizedException('Invalid or revoked refresh token');
      }

      // Look up the user to ensure they still exist and are valid
      const user = await this.usersRepository.findOne({ where: { id: payload.sub } });
      if (!user || user.deletedAt) {
        throw new UnauthorizedException('User not found');
      }

      // Revoke the current refresh token and issue a new pair (rotation)
      storedToken.revokedAt = new Date();
      await this.refreshTokensRepository.save(storedToken);

      const preservedAmr = Array.isArray(payload.amr)
        ? payload.amr.filter((method) => typeof method === 'string' && method.length > 0)
        : undefined;
      const tokens = await this.generateTokens(user, reqInfo, {
        amr: preservedAmr,
      });

      return {
        success: true,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      };
    } catch (err) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(refreshToken: string) {
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    await this.refreshTokensRepository.update({ tokenHash }, { revokedAt: new Date() });
    return { success: true, message: 'Logged out successfully' };
  }

  async getActiveSessions(userId: string, currentSessionId?: string) {
    const sessions = await this.refreshTokensRepository.find({
      where: { userId, revokedAt: null },
      order: { createdAt: 'DESC' },
    });

    return sessions.map((session) => {
      const isCurrent = Boolean(currentSessionId && session.id === currentSessionId);
      return {
        id: session.id,
        userAgent: session.userAgent,
        ipAddress: session.ipAddress,
        createdAt: session.createdAt,
        isCurrent,
        device: session.userAgent,
        ip: session.ipAddress,
        current: isCurrent,
      };
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.refreshTokensRepository.findOne({
      where: { id: sessionId, userId },
    });
    if (!session) {
      throw new BadRequestException('Session not found');
    }
    session.revokedAt = new Date();
    await this.refreshTokensRepository.save(session);
    return { success: true, message: 'Session revoked' };
  }

  async revokeAllOtherSessions(userId: string, currentRefreshToken?: string, currentAccessSessionId?: string) {
    let currentSessionId: string | undefined;

    if (typeof currentRefreshToken === 'string' && currentRefreshToken.length > 0) {
      const currentTokenHash = crypto.createHash('sha256').update(currentRefreshToken).digest('hex');
      const currentSession = await this.refreshTokensRepository.findOne({
        where: { tokenHash: currentTokenHash, userId, revokedAt: null },
      });
      currentSessionId = currentSession?.id;
    }

    if (!currentSessionId && currentAccessSessionId) {
      const currentSession = await this.refreshTokensRepository.findOne({
        where: { id: currentAccessSessionId, userId, revokedAt: null },
      });
      currentSessionId = currentSession?.id;
    }

    if (!currentSessionId) {
      throw new BadRequestException('Current session could not be identified. Sign in again and retry.');
    }

    await this.refreshTokensRepository.createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: new Date() })
      .where('user_id = :userId', { userId })
      .andWhere('revoked_at IS NULL')
      .andWhere('id != :currentSessionId', { currentSessionId })
      .execute();

    return { success: true, message: 'All other sessions logged out' };
  }

  async register(registerDto: RegisterDto, meta?: { ipAddress?: string; userAgent?: string }) {
    if (registerDto.tosAccepted !== true || !registerDto.tosConsentVersion?.trim()) {
      throw new BadRequestException('You must agree to the Terms of Service and Privacy Policy to create an account.');
    }

    if (!this.isPasswordComplex(registerDto.password)) {
      throw new BadRequestException(
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
      );
    }

    // Phone is optional at signup — collected progressively when the user
    // takes a phone-relevant action (SMS alerts, Sprint Mail, phone login).
    // When it IS provided it must normalize to a valid E.164-capable number.
    const phoneProvided = typeof registerDto.phone === 'string' && registerDto.phone.trim() !== '';
    const normalizedPhone = this.normalizePhoneNumber(registerDto.phone);
    if (phoneProvided && !normalizedPhone) {
      throw new BadRequestException('A valid phone number with country code is required.');
    }

    const existingUser = await this.usersRepository.findOne({ 
      where: { email: registerDto.email } 
    });
    if (existingUser) {
      throw new UnauthorizedException('User already exists');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);
    const verificationToken = this.generateSecureToken();
    const verificationExpires = new Date();
    verificationExpires.setHours(verificationExpires.getHours() + 24); // 24 hours

    const user = this.usersRepository.create({
      email: registerDto.email,
      password: hashedPassword,
      firstName: registerDto.firstName,
      lastName: registerDto.lastName,
      phone: normalizedPhone,
      role: 'customer',
      emailVerified: false,
    });

    await this.usersRepository.save(user);

    // Founder welcome is part of account creation but independent of email
    // verification. Fire-and-forget: a mail-provider failure must never stall,
    // fail, or roll back registration. Because users are created exactly once,
    // invoking it only at this creation point also keeps it once-per-user.
    this.emailService.sendWelcomeEmail(user.email, user.firstName)
      .then((sent) => {
        if (!sent) {
          this.logger.warn(`Welcome email was not sent for ${user.email}`);
        }
      })
      .catch((err) =>
        this.logger.warn(`Welcome email send failed for ${user.email}: ${err instanceof Error ? err.message : err}`),
      );

    // Consumer refer-a-friend attribution is additive and must never block or
    // leak into account creation. The exact click row is linked when present;
    // otherwise the signup itself is recorded so verification friction cannot
    // lose the attribution.
    if (registerDto.referralCode) {
      try {
        await this.consumerReferralsService.attachReferredUser(
          registerDto.referralCode,
          user.id,
          registerDto.referralClickId,
        );
      } catch (err) {
        this.logger.warn(`consumer referral attach failed for ${user.id}: ${err instanceof Error ? err.message : err}`);
      }
    }

    // Partner (SIP-XXXXXX) attribution — the consumer arrived via a dealer/
    // partner /r/:code link. Atomic with registration so a client-side hiccup
    // can never lose the attribution; invalid/inactive codes fail silently and
    // never block or leak into account creation. Consent stays OFF — sharing
    // milestones with the partner is a separate explicit opt-in on the landing
    // page or in Settings. No firstName is attached without that consent.
    if (registerDto.partnerReferralCode) {
      try {
        await this.referralPartnersService.attachConsumer(
          registerDto.partnerReferralCode,
          user.id,
          { consentToShare: false },
        );
      } catch (err) {
        this.logger.warn(`partner referral attach failed for ${user.id}: ${err instanceof Error ? err.message : err}`);
      }
    }

    // Every account is a referral source from minute one: issue the member's
    // personal refer-a-friend code eagerly at signup rather than waiting for a
    // /referrals visit. Non-blocking — a code-issuance hiccup must never fail
    // registration, and first /referrals access retries idempotently.
    try {
      await this.consumerReferralsService.ensureCode(user.id);
    } catch (err) {
      this.logger.warn(`consumer referral code issuance failed for ${user.id}: ${err instanceof Error ? err.message : err}`);
    }

    // Record ToS clickwrap assent for enforceability/audit (versioned language).
    if (registerDto.tosAccepted) {
      await this.consentLogsRepository.save(
        this.consentLogsRepository.create({
          emailAddress: user.email,
          phoneNumber: normalizedPhone,
          consentType: ConsentType.TERMS_OF_SERVICE,
          consentMethod: ConsentMethod.WEB_FORM,
          granted: true,
          consentLanguage: `I agree to the Settle In Peace Terms of Service and Privacy Policy (version: ${registerDto.tosConsentVersion || 'unspecified'}).`,
          pageVersion: registerDto.tosConsentVersion || undefined,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
          consentTimestamp: new Date(),
        }),
      );
    }

    // Log registration activity
    await this.activitiesService.createActivity(
      user.id,
      'register',
      'User registered',
      { email: user.email, firstName: user.firstName, lastName: user.lastName }
    );

    // Issue the session immediately. Email verification remains mandatory,
    // but it is enforced progressively at sensitive/regulated actions rather
    // than as a hard gate that strands a brand-new account outside the product.
    const tokens = await this.generateTokens(user, meta);
    const response: Record<string, unknown> = {
      success: true,
      requiresVerification: true,
      emailVerificationRequired: true,
      email: user.email,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user: {
        id: user.id,
        email: user.email,
        role: user.role || 'customer',
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        emailVerified: false,
        phoneVerified: user.phoneVerified ?? false,
        phoneVerifiedAt: user.phoneVerifiedAt,
        createdAt: user.createdAt,
      },
      message: 'Account created — check your email for a verification code.',
    };

    // Send email OTP for verification (logged to console in dev mode when no RESEND_API_KEY)
    if (process.env.NODE_ENV === 'development' && !process.env.RESEND_API_KEY) {
      const otpResult = await this.sendEmailOtp(user.email);
      response.message = otpResult.message || 'Account created — check your email for a verification code.';
      if (otpResult.devCode) response.devCode = otpResult.devCode;
      return response;
    }

    // Fire-and-forget in prod — a slow mail provider must not stall signup.
    // The user can always re-request the code from the verification banner.
    this.sendEmailOtp(user.email).catch((err) =>
      this.logger.warn(`Registration OTP send failed for ${user.email}: ${err instanceof Error ? err.message : err}`),
    );

    return response;
  }

  async getProfile(userId: string) {
    const user = await this.usersRepository.findOne({ where: { id: userId, deletedAt: null } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const { password: _, ...result } = user;
    return result;
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto, internalKey?: string) {
    // Internal service key (trusted web edge) unlocks reset internals so the
    // frontend can send a fallback email when our mailer fails. Normal clients
    // never receive those fields.
    const isInternal =
      !!process.env.INTERNAL_API_KEY &&
      internalKey === process.env.INTERNAL_API_KEY;

    const user = await this.usersRepository.findOne({
      where: { email: forgotPasswordDto.email }
    });

    if (!user) {
      // Don't reveal if email exists for security
      return { success: true, message: 'If email exists, password reset link sent' };
    }

    // Generate reset token
    const resetToken = this.generateSecureToken();
    const resetTokenExpires = new Date();
    resetTokenExpires.setHours(resetTokenExpires.getHours() + 1); // 1 hour expiration

    await this.usersRepository.update(user.id, {
      resetToken,
      resetTokenExpires,
    });

    // Send password reset email (logged to console in dev mode when no RESEND_API_KEY)
    const emailSent = await this.emailService.sendPasswordResetEmail(user.email, resetToken, user.firstName);

    const response: Record<string, unknown> = {
      success: true,
      message: 'Password reset link sent',
    };
    if (isInternal) {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3025';
      response._resetToken = resetToken;
      response._emailSent = emailSent;
      response._sendTo = user.email;
      response._firstName = user.firstName;
      response._resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;
    }
    return response;
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const user = await this.usersRepository.findOne({ 
      where: { resetToken: resetPasswordDto.token } 
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (user.resetTokenExpires && user.resetTokenExpires < new Date()) {
      throw new BadRequestException('Reset token has expired');
    }

    if (resetPasswordDto.password !== resetPasswordDto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    if (!this.isPasswordComplex(resetPasswordDto.password)) {
      throw new BadRequestException(
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
      );
    }

    const hashedPassword = await bcrypt.hash(resetPasswordDto.password, 10);

    await this.usersRepository.update(user.id, {
      password: hashedPassword,
      resetToken: null,
      resetTokenExpires: null,
      lastPasswordChangeAt: new Date(),
    });

    // A password reset is a credential recovery event: revoke every existing
    // refresh session so a stolen pre-reset session cannot survive it.
    await this.refreshTokensRepository.update(
      { userId: user.id },
      { revokedAt: new Date() },
    );

    // Send password reset confirmation email (logged to console in dev mode)
    try {
      await this.emailService.sendPasswordResetConfirmation(user);
    } catch (err) {
      this.logger.error(`Failed to send password reset confirmation: ${err instanceof Error ? err.message : String(err)}`);
    }

    return { success: true, message: 'Password reset successfully' };
  }

  private async recordFailedLogin(user: User): Promise<void> {
    const failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    const accountLocked = failedLoginAttempts >= 5;
    const lockoutExpiresAt = accountLocked ? new Date(Date.now() + 15 * 60 * 1000) : null;
    await this.usersRepository.update(user.id, {
      failedLoginAttempts,
      lastFailedLoginAt: new Date(),
      accountLocked,
      lockoutExpiresAt,
    });
  }

  private isPasswordComplex(password: string): boolean {
    return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password);
  }

  /**
   * Normalize common user-entered phone formats to E.164. Numbers without an
   * explicit country code are treated as US/Canada only when they are 10 or
   * 11 digits; longer international numbers must include the leading plus so
   * the country code is unambiguous.
   */
  private normalizePhoneNumber(phone?: string | null): string | null {
    if (!phone || typeof phone !== 'string') return null;
    const trimmed = phone.trim();
    if (!trimmed) return null;

    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return null;

    if (trimmed.startsWith('+')) {
      return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
    }

    // US/Canada local or national format: (555) 123-4567 or 1-555-123-4567.
    if (/^1\d{10}$/.test(digits)) return `+${digits}`;
    if (/^[2-9]\d{9}$/.test(digits)) return `+1${digits}`;

    return null;
  }

  private generateSecureToken(): string {
    // Generate a cryptographically secure random token
    const array = new Uint32Array(8);
    crypto.getRandomValues(array);
    return Array.from(array, (byte) => byte.toString(16)).join('');
  }

  async verifyEmail(verifyEmailDto: VerifyEmailDto) {
    const user = await this.usersRepository.findOne({ 
      where: { emailVerificationToken: verifyEmailDto.token } 
    });

    if (!user) {
      throw new BadRequestException('Invalid verification token');
    }

    if (user.emailVerificationExpires && user.emailVerificationExpires < new Date()) {
      throw new BadRequestException('Verification token has expired');
    }

    await this.usersRepository.update(user.id, {
      emailVerified: true,
      emailVerificationToken: null,
      emailVerificationExpires: null,
    });

    return { success: true, message: 'Email verified successfully' };
  }

  async resendVerificationEmail(email: string) {
    const user = await this.usersRepository.findOne({ where: { email } });
    
    if (!user) {
      // Don't reveal if email exists for security
      return { success: true, message: 'If email exists, verification link sent' };
    }

    if (user.emailVerified) {
      return { success: true, message: 'Email already verified' };
    }

    const verificationToken = this.generateSecureToken();
    const verificationExpires = new Date();
    verificationExpires.setHours(verificationExpires.getHours() + 24);

    await this.usersRepository.update(user.id, {
      emailVerificationToken: verificationToken,
      emailVerificationExpires: verificationExpires,
    });

    // Send verification email
    await this.emailService.sendVerificationEmail(user.email, verificationToken, user.firstName);

    return {
      success: true,
      message: 'Verification email sent',
    };
  }

  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Email is the account root — password resets and OTP recovery both
    // flow through it, so a self-service email change turns any hijacked
    // session into a full takeover. Owner policy: email changes go through
    // support only, where identity can be verified out-of-band. Rejecting
    // here (not just hiding the field in the UI) because a gate that only
    // exists in the frontend is not a gate.
    if (updateProfileDto.email && updateProfileDto.email !== user.email) {
      throw new BadRequestException('Email changes must go through support — contact help@settleinpeace.com');
    }

    // Reset phone verification if phone number changed. Common formatting is
    // normalized to E.164 before it is stored or sent to Telnyx. An explicit
    // blank clears the phone; omitting the field leaves it unchanged.
    const normalizedPhone = updateProfileDto.phone === undefined
      ? undefined
      : updateProfileDto.phone.trim() === ''
        ? null
        : this.normalizePhoneNumber(updateProfileDto.phone);
    if (updateProfileDto.phone !== undefined && updateProfileDto.phone.trim() !== '' && !normalizedPhone) {
      throw new BadRequestException('Phone number must include a valid country code.');
    }
    const phoneChanged = normalizedPhone !== undefined && normalizedPhone !== user.phone;

    let dob: string | undefined;
    if (updateProfileDto.dateOfBirth !== undefined) {
      // Normalize MM/DD/YYYY → YYYY-MM-DD; ISO passes through.
      const raw = updateProfileDto.dateOfBirth.trim();
      const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      dob = m
        ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
        : raw;
      if (Number.isNaN(Date.parse(dob))) {
        throw new BadRequestException('Date of birth is not a valid date.');
      }
    }

    const updates: Record<string, unknown> = {};
    if (updateProfileDto.firstName !== undefined) updates.firstName = updateProfileDto.firstName;
    if (updateProfileDto.lastName !== undefined) updates.lastName = updateProfileDto.lastName;
    if (normalizedPhone !== undefined) updates.phone = normalizedPhone;
    if (dob !== undefined) updates.dateOfBirth = dob;
    if (updateProfileDto.emailNotifications !== undefined) updates.emailNotifications = updateProfileDto.emailNotifications;
    if (updateProfileDto.smsNotifications !== undefined) updates.smsNotifications = updateProfileDto.smsNotifications;
    if (phoneChanged) {
      Object.assign(updates, {
        phoneVerified: false,
        phoneVerifiedAt: null,
        phoneOtpCode: null,
        phoneOtpExpires: null,
        phoneOtpAttempts: 0,
      });
    }

    if (Object.keys(updates).length > 0) {
      await this.usersRepository.update(userId, updates);
    }

    // Log profile update activity
    await this.activitiesService.createActivity(
      userId,
      'profile_update',
      'User updated profile',
      { changes: updateProfileDto }
    );

    const updatedUser = await this.usersRepository.findOne({ where: { id: userId } });
    const { password: _, ...result } = updatedUser!;
    return result;
  }

  async deleteAccount(userId: string) {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Soft-delete the row for FK/audit continuity, but erase the direct
    // identifiers and every credential that could later re-authenticate the
    // tombstoned account. Scrambling the unique email is what makes the
    // address available for a future signup.
    const deletedAt = new Date();
    await this.usersRepository.update(userId, {
      email: `deleted-${userId}@deleted.settleinpeace.com`,
      password: null,
      firstName: null,
      lastName: null,
      phone: null,
      emailVerified: false,
      emailVerificationToken: null,
      emailVerificationExpires: null,
      phoneVerified: false,
      phoneVerifiedAt: null,
      phoneOtpCode: null,
      phoneOtpExpires: null,
      phoneOtpAttempts: 0,
      otpCode: null,
      otpExpires: null,
      otpAttempts: 0,
      resetToken: null,
      resetTokenExpires: null,
      passkeyCredentialId: null,
      passkeyPublicKey: null,
      passkeyCounter: 0,
      passkeyTransports: null,
      passkeyVerifiedAt: null,
      deletedAt,
    });
    await this.refreshTokensRepository.update(
      { userId },
      { revokedAt: deletedAt },
    );
    await this.webAuthnService.removeAllCredentials(userId).catch((err) => {
      // Legacy databases predate the multi-passkey table. The user row and
      // refresh tokens above are the critical deletion boundary; log and keep
      // the API contract stable where that optional table is absent.
      this.logger.warn(`Passkey cleanup skipped for deleted user ${userId}: ${err instanceof Error ? err.message : err}`);
    });
    await this.activitiesService.redactUserPii(userId);

    await this.activitiesService.createActivity(
      userId,
      'account_deleted',
      'User deleted their account',
    );

    return { success: true, message: 'Account deleted successfully' };
  }

  // ============================================================
  // OTP via Email
  // ============================================================

  async sendEmailOtp(email: string): Promise<{ success: boolean; message: string; devCode?: string }> {
    // Guard: an empty/missing email must never reach findOne — TypeORM drops
    // undefined where-clauses and would match (and overwrite the OTP of) an
    // arbitrary user row, then fail the send with "Missing `to` field".
    if (!email || typeof email !== 'string') {
      return { success: true, message: 'If an account exists, a verification code was sent' };
    }

    const user = await this.usersRepository.findOne({ where: { email } });
    if (!user || !user.email) {
      // Don't reveal if email exists for security
      return { success: true, message: 'If an account exists, a verification code was sent' };
    }

    const code = crypto.randomInt(100000, 999999).toString();
    const expires = new Date();
    expires.setMinutes(expires.getMinutes() + 10); // 10 minute expiry

    await this.usersRepository.update(user.id, {
      otpCode: code,
      otpExpires: expires,
      otpAttempts: 0,
    });

    // Send to the canonical address on the matched row, not the raw input.
    const sent = await this.emailService.sendOtpEmail(user.email, code, user.firstName);

    // In dev mode (no RESEND_API_KEY) or if email fails, return the code for testing
    if (!process.env.RESEND_API_KEY) {
      return { success: true, message: 'Verification code sent (dev mode)', devCode: process.env.NODE_ENV === 'development' ? code : undefined };
    }

    if (!sent) {
      return { success: false, message: 'Failed to send verification code', devCode: process.env.NODE_ENV === 'development' ? code : undefined };
    }

    return { success: true, message: 'Verification code sent to your email' };
  }

  async verifyEmailOtp(email: string, code: string) {
    // Use a query builder to select the otpCode column (it's select: false in entity)
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.otpCode')
      .where('user.email = :email', { email })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid email or code');
    }

    if (!user.otpCode || !user.otpExpires) {
      throw new BadRequestException('No verification code was sent. Please request a new code.');
    }

    if (user.otpExpires < new Date()) {
      throw new BadRequestException('Verification code has expired. Please request a new code.');
    }

    // Check attempt limit
    if ((user.otpAttempts || 0) >= 5) {
      throw new BadRequestException('Too many attempts. Please request a new code.');
    }

    if (user.otpCode !== code) {
      await this.usersRepository.update(user.id, {
        otpAttempts: (user.otpAttempts || 0) + 1,
      });
      throw new UnauthorizedException('Invalid verification code');
    }

    // Clear OTP and mark email verified
    await this.usersRepository.update(user.id, {
      otpCode: null,
      otpExpires: null,
      otpAttempts: 0,
      emailVerified: true,
    });

    // Generate tokens
    const tokens = await this.generateTokens(user);

    await this.activitiesService.createActivity(
      user.id,
      'otp_login',
      'User logged in via email OTP',
      { email: user.email },
    );

    // Once email ownership is proven, kick off phone ownership verification
    // for accounts that have a phone but have not verified it yet. This is
    // deliberately non-blocking: a carrier/provider hiccup must not prevent
    // the completed email verification sign-in.
    const phoneVerificationSent = !user.emailVerified && !!user.phone && !user.phoneVerified;
    if (phoneVerificationSent) {
      this.sendPhoneOtp(user.id).catch((err) =>
        this.logger.warn(`Post-email-verification SMS OTP failed for user ${user.id}: ${err instanceof Error ? err.message : err}`),
      );
    }

    return {
      success: true,
      requiresPhoneVerification: !!user.phone && !user.phoneVerified,
      phoneVerificationSent,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user: {
        id: user.id,
        email: user.email,
        role: user.role || 'customer',
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        emailVerified: true,
        phoneVerified: user.phoneVerified ?? false,
        phoneVerifiedAt: user.phoneVerifiedAt,
        createdAt: user.createdAt,
      },
    };
  }

  // ============================================================
  // Phone (SMS) Verification
  // ============================================================

  async sendPhoneOtp(userId: string): Promise<{ success: boolean; message: string; devCode?: string }> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (!user.phone) {
      throw new BadRequestException('No phone number on file. Please add a phone number first.');
    }
    const normalizedPhone = this.normalizePhoneNumber(user.phone);
    if (!normalizedPhone) {
      throw new BadRequestException('Phone number must include a valid country code before it can be verified.');
    }

    const code = crypto.randomInt(100000, 999999).toString();
    const expires = new Date();
    expires.setMinutes(expires.getMinutes() + 10);

    await this.usersRepository.update(userId, {
      phone: normalizedPhone,
      phoneOtpCode: code,
      phoneOtpExpires: expires,
      phoneOtpAttempts: 0,
    });

    const result = await this.telnyxService.sendOTP(normalizedPhone, code);

    if (!process.env.TELNYX_API_KEY || !process.env.TELNYX_FROM_NUMBER) {
      this.logger.log(`[DEV SMS] Phone OTP for ${normalizedPhone}: ${code}`);
      return { success: true, message: 'Verification code sent (dev mode)', devCode: process.env.NODE_ENV === 'development' ? code : undefined };
    }

    if (!result.success) {
      return { success: false, message: result.error || 'Failed to send SMS', devCode: process.env.NODE_ENV === 'development' ? code : undefined };
    }

    return { success: true, message: 'Verification code sent to your phone' };
  }

  async verifyPhoneOtp(userId: string, code: string): Promise<{ success: boolean; message: string }> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.phoneOtpCode')
      .where('user.id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.phoneOtpCode || !user.phoneOtpExpires) {
      throw new BadRequestException('No verification code was sent. Please request a new code.');
    }

    if (user.phoneOtpExpires < new Date()) {
      throw new BadRequestException('Verification code has expired. Please request a new code.');
    }

    if ((user.phoneOtpAttempts || 0) >= 5) {
      throw new BadRequestException('Too many attempts. Please request a new code.');
    }

    if (user.phoneOtpCode !== code) {
      await this.usersRepository.update(userId, {
        phoneOtpAttempts: (user.phoneOtpAttempts || 0) + 1,
      });
      throw new UnauthorizedException('Invalid verification code');
    }

    await this.usersRepository.update(userId, {
      phoneOtpCode: null,
      phoneOtpExpires: null,
      phoneOtpAttempts: 0,
      phoneVerified: true,
      phoneVerifiedAt: new Date(),
    });

    await this.activitiesService.createActivity(
      userId,
      'phone_verified',
      'User verified phone number',
      { phone: user.phone },
    );

    return { success: true, message: 'Phone number verified' };
  }


}