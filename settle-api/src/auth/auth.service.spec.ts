import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { User } from '../entities/user.entity';
import { Provider } from '../entities/provider.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { ConsentLog } from '../entities/consent-log.entity';
import { ActivitiesService } from '../activities/activities.service';
import { EmailService } from '../email/email.service';
import { TelnyxService } from './telnyx.service';
import { WebAuthnService } from '../webauthn/webauthn.service';
import { RegisterDto } from './dtos/register.dto';
import { ConsumerReferralsService } from '../consumer-referrals/consumer-referrals.service';

// Mock the email service module — the repo has an extensionless
// ``email.service`` file that Jest would pick up before ``email.service.ts``,
// causing a parse error.  An explicit factory avoids loading the real file.
jest.mock('../email/email.service', () => ({
  EmailService: jest.fn().mockImplementation(() => ({
    sendVerificationEmail: jest.fn().mockResolvedValue(true),
    sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
    sendPasswordResetConfirmation: jest.fn().mockResolvedValue(true),
    sendOtpEmail: jest.fn().mockResolvedValue(true),
    sendWelcomeEmail: jest.fn().mockResolvedValue(true),
  })),
}));


// Mock TelnyxService to avoid loading the Telnyx SDK in tests
jest.mock('./telnyx.service', () => ({
  TelnyxService: jest.fn().mockImplementation(() => ({
    sendOTP: jest.fn().mockResolvedValue({ success: true }),
  })),
}));

describe('AuthService', () => {
  let service: AuthService;
  let usersRepository: any;
  let providersRepository: any;
  let refreshTokensRepository: any;
  let consentLogsRepository: any;
  let jwtService: any;
  let activitiesService: any;
  let emailService: any;
  let telnyxService: any;
  let webAuthnService: any;
  let consumerReferralsService: any;

  beforeEach(async () => {
    usersRepository = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    providersRepository = {
      findOne: jest.fn(),
    };
    refreshTokensRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    consentLogsRepository = {
      create: jest.fn((data) => data),
      save: jest.fn(async (data) => data),
    };
    jwtService = {
      sign: jest.fn().mockReturnValue('mock-jwt-token'),
      verify: jest.fn(),
    };
    activitiesService = {
      createActivity: jest.fn().mockResolvedValue(undefined),
      redactUserPii: jest.fn().mockResolvedValue(undefined),
    };
    webAuthnService = {
      removeAllCredentials: jest.fn().mockResolvedValue({ success: true }),
    };
    telnyxService = {
      sendOTP: jest.fn().mockResolvedValue({ success: true }),
    };
    emailService = {
      sendVerificationEmail: jest.fn().mockResolvedValue(true),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
      sendPasswordResetConfirmation: jest.fn().mockResolvedValue(true),
      sendOtpEmail: jest.fn().mockResolvedValue(true),
      sendWelcomeEmail: jest.fn().mockResolvedValue(true),
    };
    consumerReferralsService = {
      attachReferredUser: jest.fn().mockResolvedValue({ attached: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: usersRepository },
        { provide: getRepositoryToken(Provider), useValue: providersRepository },
        { provide: getRepositoryToken(RefreshToken), useValue: refreshTokensRepository },
        { provide: getRepositoryToken(ConsentLog), useValue: consentLogsRepository },
        { provide: JwtService, useValue: jwtService },
        { provide: ActivitiesService, useValue: activitiesService },
        { provide: EmailService, useValue: emailService },
        { provide: TelnyxService, useValue: telnyxService },
        { provide: WebAuthnService, useValue: webAuthnService },
        { provide: ConsumerReferralsService, useValue: consumerReferralsService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  // ── Helper: create a mock user with a real bcrypt hash ────────────────
  const createMockUser = async (overrides: Partial<User> = {}): Promise<User> => {
    const hashedPassword = await bcrypt.hash('StrongP@ss1', 10);
    return {
      id: 'user-uuid-1',
      email: 'test@example.com',
      password: hashedPassword,
      role: 'customer',
      firstName: 'Test',
      lastName: 'User',
      phone: '5551234567',
      emailVerified: false,
      accountLocked: false,
      failedLoginAttempts: 0,
      lockoutExpiresAt: null,
      createdAt: new Date(),
      ...overrides,
    } as User;
  };

  // ═════════════════════════════════════════════════════════════════════
  // 1. AUTH FLOW
  // ═════════════════════════════════════════════════════════════════════
  describe('Auth flow', () => {
    describe('register', () => {
      it('registers a new user, returns tokens immediately, and defers email verification', async () => {
        usersRepository.findOne.mockResolvedValue(null);
        const createdUser = { id: 'new-user-id', email: 'new@test.com', role: 'customer', firstName: 'New', lastName: 'User' };
        usersRepository.create.mockReturnValue(createdUser);
        usersRepository.save.mockResolvedValue(createdUser);

        const dto: RegisterDto = {
          email: 'new@test.com',
          password: 'StrongP@ss1',
          phone: '+15551234567',
          firstName: 'New',
          lastName: 'User',
          tosAccepted: true,
          tosConsentVersion: 'register-v1',
        };

        const result = await service.register(dto);

        expect(result.success).toBe(true);
        expect(result.requiresVerification).toBe(true);
        expect(result.emailVerificationRequired).toBe(true);
        expect(result.email).toBe('new@test.com');
        expect(result.accessToken).toBeDefined();
        expect(result.refreshToken).toBeDefined();
        expect((result.user as any).emailVerified).toBe(false);
        expect(result.message).toBeDefined();
        expect(emailService.sendWelcomeEmail).toHaveBeenCalledWith('new@test.com', 'New');
      });

      it('does not fail registration when the welcome email sender rejects', async () => {
        usersRepository.findOne.mockResolvedValue(null);
        const createdUser = { id: 'new-user-id', email: 'maildown@test.com', role: 'customer', firstName: 'Mail' };
        usersRepository.create.mockReturnValue(createdUser);
        usersRepository.save.mockResolvedValue(createdUser);
        emailService.sendWelcomeEmail.mockRejectedValueOnce(new Error('resend down'));

        const result = await service.register({
          email: 'maildown@test.com',
          password: 'StrongP@ss1',
          firstName: 'Mail',
          tosAccepted: true,
          tosConsentVersion: 'register-v1',
        });

        expect(result.success).toBe(true);
        expect(emailService.sendWelcomeEmail).toHaveBeenCalledWith('maildown@test.com', 'Mail');
      });

      it('rejects duplicate email registration', async () => {
        usersRepository.findOne.mockResolvedValue({ id: 'existing', email: 'dup@test.com' });

        const dto: RegisterDto = {
          email: 'dup@test.com',
          password: 'StrongP@ss1',
          phone: '+15551234567',
          tosAccepted: true,
          tosConsentVersion: 'register-v1',
        };

        await expect(service.register(dto)).rejects.toThrow(UnauthorizedException);
      });

      it('rejects registration without Terms of Service assent', async () => {
        usersRepository.findOne.mockResolvedValue(null);

        const dto: RegisterDto = {
          email: 'no-consent@test.com',
          password: 'StrongP@ss1',
          phone: '+15551234567',
        };

        await expect(service.register(dto)).rejects.toThrow(BadRequestException);
        expect(usersRepository.save).not.toHaveBeenCalled();
      });

      it('rejects registration without a Terms of Service version', async () => {
        usersRepository.findOne.mockResolvedValue(null);

        const dto: RegisterDto = {
          email: 'no-consent-version@test.com',
          password: 'StrongP@ss1',
          phone: '+15551234567',
          tosAccepted: true,
        };

        await expect(service.register(dto)).rejects.toThrow(BadRequestException);
        expect(usersRepository.save).not.toHaveBeenCalled();
      });

      it('accepts registration without a phone number (phone collection is progressive)', async () => {
        usersRepository.findOne.mockResolvedValue(null);

        const dto = {
          email: 'missing-phone@test.com',
          password: 'StrongP@ss1',
          tosAccepted: true,
          tosConsentVersion: 'register-v1',
        } as RegisterDto;

        usersRepository.create.mockReturnValue({ id: 'no-phone-user', email: dto.email, role: 'customer' });
        usersRepository.save.mockResolvedValue({ id: 'no-phone-user', email: dto.email, role: 'customer' });

        const result = await service.register(dto);

        expect(result.success).toBe(true);
        expect(result.accessToken).toBeDefined();
        expect(usersRepository.create).toHaveBeenCalledWith(
          expect.objectContaining({ phone: null }),
        );
      });

      it('rejects registration with an ambiguous or invalid phone number', async () => {
        usersRepository.findOne.mockResolvedValue(null);

        const dto: RegisterDto = {
          email: 'bad-phone@test.com',
          password: 'StrongP@ss1',
          phone: '12345',
          tosAccepted: true,
          tosConsentVersion: 'register-v1',
        };

        await expect(service.register(dto)).rejects.toThrow(BadRequestException);
        expect(usersRepository.save).not.toHaveBeenCalled();
      });

      it('normalizes a formatted US phone number before saving', async () => {
        usersRepository.findOne.mockResolvedValue(null);
        const createdUser = { id: 'new-user-id', email: 'phone@test.com', role: 'customer' };
        usersRepository.create.mockReturnValue(createdUser);
        usersRepository.save.mockResolvedValue(createdUser);

        const result = await service.register({
          email: 'phone@test.com',
          password: 'StrongP@ss1',
          phone: '(555) 123-4567',
          tosAccepted: true,
          tosConsentVersion: 'register-v1',
        });

        expect(result.success).toBe(true);
        expect(usersRepository.create).toHaveBeenCalledWith(
          expect.objectContaining({ phone: '+15551234567' }),
        );
      });
    });

    describe('login', () => {
      it('logs in a verified user and returns tokens', async () => {
        const mockUser = await createMockUser({ emailVerified: true });
        const { password: _, ...userWithoutPassword } = mockUser;

        const result = await service.login(userWithoutPassword);

        expect(result.success).toBe(true);
        expect(result.accessToken).toBeDefined();
        expect(result.refreshToken).toBeDefined();
        expect(result.user.email).toBe('test@example.com');
        expect(activitiesService.createActivity).toHaveBeenCalledWith(
          mockUser.id,
          'login',
          'User logged in',
          { email: mockUser.email },
        );
      });

      it('logs in unverified users immediately while keeping verification progressive', async () => {
        const mockUser = await createMockUser({ emailVerified: false });
        const { password: _, ...userWithoutPassword } = mockUser;

        const result: any = await service.login(userWithoutPassword);

        expect(result.success).toBe(true);
        expect(result.requiresVerification).toBeUndefined();
        expect(result.accessToken).toBeDefined();
        expect(result.refreshToken).toBeDefined();
        expect(result.user.email).toBe('test@example.com');
        expect(result.user.emailVerified).toBe(false);
      });

      it('does not log activity for provider role', async () => {
        const providerUser = { id: 'p1', email: 'p@test.com', role: 'provider', firstName: 'Corp', lastName: '', emailVerified: true };

        const result = await service.login(providerUser);

        expect(result.success).toBe(true);
        expect(activitiesService.createActivity).not.toHaveBeenCalled();
      });
    });

    describe('getProfile', () => {
      it('returns the user profile without password', async () => {
        const mockUser = await createMockUser();
        usersRepository.findOne.mockResolvedValue(mockUser);

        const result = await service.getProfile('user-uuid-1');

        expect(result.email).toBe('test@example.com');
        expect(result.id).toBe('user-uuid-1');
        expect((result as any).password).toBeUndefined();
      });

      it('throws UnauthorizedException when user not found', async () => {
        usersRepository.findOne.mockResolvedValue(null);

        await expect(service.getProfile('nonexistent')).rejects.toThrow(UnauthorizedException);
      });
    });

    describe('refreshToken', () => {
      it('exchanges a valid refresh token for a new access token', async () => {
        const mockUser = await createMockUser();
        jwtService.verify.mockReturnValue({ sub: mockUser.id, email: mockUser.email });
        usersRepository.findOne.mockResolvedValue(mockUser);
        refreshTokensRepository.findOne.mockResolvedValue({ id: 'token-1', userId: mockUser.id, revokedAt: null });
        refreshTokensRepository.save.mockResolvedValue(true);

        const result = await service.refreshToken('valid-refresh-token');

        expect(result.success).toBe(true);
        expect(result.accessToken).toBeDefined();
        expect(result.expiresIn).toBe(3600);
        expect(jwtService.sign).toHaveBeenCalledWith(
          expect.objectContaining({ sub: mockUser.id }),
          expect.objectContaining({ expiresIn: '1h' }),
        );
      });

      it('preserves passkey MFA claims when rotating a refresh token', async () => {
        const mockUser = await createMockUser({ emailVerified: true });
        jwtService.verify.mockReturnValue({
          sub: mockUser.id,
          email: mockUser.email,
          amr: ['passkey', 'mfa'],
          sid: 'previous-session-row',
        });
        usersRepository.findOne.mockResolvedValue(mockUser);
        refreshTokensRepository.findOne.mockResolvedValue({ id: 'previous-session-row', userId: mockUser.id, revokedAt: null });
        refreshTokensRepository.save.mockResolvedValue(true);
        refreshTokensRepository.create.mockImplementation((data) => data);

        const result = await service.refreshToken('passkey-refresh-token');

        expect(result.success).toBe(true);
        expect(jwtService.sign).toHaveBeenCalledWith(
          expect.objectContaining({ amr: ['passkey', 'mfa'], sid: expect.any(String) }),
          expect.objectContaining({ expiresIn: '1h' }),
        );
        expect(refreshTokensRepository.create).toHaveBeenCalledWith(
          expect.objectContaining({ id: expect.any(String), userId: mockUser.id }),
        );
      });

      it('rejects an invalid refresh token', async () => {
        jwtService.verify.mockImplementation(() => {
          throw new Error('invalid token');
        });

        await expect(service.refreshToken('bad-token')).rejects.toThrow(UnauthorizedException);
      });

      it('rejects a refresh token for a deleted user', async () => {
        jwtService.verify.mockReturnValue({ sub: 'deleted-user' });
        refreshTokensRepository.findOne.mockResolvedValue({ id: 'token-1', userId: 'deleted-user', revokedAt: null });
        usersRepository.findOne.mockResolvedValue(null);

        await expect(service.refreshToken('token')).rejects.toThrow(UnauthorizedException);
      });
    });

    describe('session management', () => {
      it('marks the current session and exposes canonical plus legacy device fields', async () => {
        refreshTokensRepository.find.mockResolvedValue([
          { id: 'session-current', userId: 'user-uuid-1', userAgent: 'Brave', ipAddress: '1.2.3.4', createdAt: new Date('2026-12-17T00:00:00Z'), revokedAt: null },
          { id: 'session-other', userId: 'user-uuid-1', userAgent: 'Safari', ipAddress: '5.6.7.8', createdAt: new Date('2026-12-16T00:00:00Z'), revokedAt: null },
        ]);

        const result = await service.getActiveSessions('user-uuid-1', 'session-current');

        expect(result[0]).toEqual(expect.objectContaining({
          id: 'session-current',
          userAgent: 'Brave',
          ipAddress: '1.2.3.4',
          isCurrent: true,
          device: 'Brave',
          ip: '1.2.3.4',
          current: true,
        }));
        expect(result[1].isCurrent).toBe(false);
      });

      it('can revoke other sessions using the signed access-token session id', async () => {
        refreshTokensRepository.findOne.mockResolvedValue({ id: 'session-current', userId: 'user-uuid-1', revokedAt: null });
        const execute = jest.fn().mockResolvedValue({ affected: 1 });
        const queryBuilder = {
          update: jest.fn().mockReturnThis(),
          set: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          execute,
        };
        refreshTokensRepository.createQueryBuilder.mockReturnValue(queryBuilder);

        const result = await service.revokeAllOtherSessions('user-uuid-1', undefined, 'session-current');

        expect(result.success).toBe(true);
        expect(refreshTokensRepository.findOne).toHaveBeenCalledWith({
          where: { id: 'session-current', userId: 'user-uuid-1', revokedAt: null },
        });
        expect(execute).toHaveBeenCalled();
      });

      it('refuses to revoke every session when the current session cannot be identified', async () => {
        await expect(service.revokeAllOtherSessions('user-uuid-1')).rejects.toThrow(BadRequestException);
        expect(refreshTokensRepository.createQueryBuilder).not.toHaveBeenCalled();
      });
    });

    describe('logout', () => {
      it('returns success', async () => {
        refreshTokensRepository.update.mockResolvedValue(true);

        const result = await service.logout('some-refresh-token');

        expect(result.success).toBe(true);
        expect(result.message).toContain('Logged out');
      });
    });
  });

  // ═════════════════════════════════════════════════════════════════════
  // 2. PASSWORD VALIDATION
  // ═════════════════════════════════════════════════════════════════════
  describe('Password validation', () => {
    it('rejects a password with no uppercase letter', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const dto: RegisterDto = {
        email: 'pw1@test.com',
        password: 'alllowercase1!',
        phone: '+15551234567',
        tosAccepted: true,
        tosConsentVersion: 'register-v1',
      };

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });

    it('rejects a password with no lowercase letter', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const dto: RegisterDto = {
        email: 'pw2@test.com',
        password: 'ALLUPPERCASE1!',
        phone: '+15551234567',
        tosAccepted: true,
        tosConsentVersion: 'register-v1',
      };

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });

    it('rejects a password with no number', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const dto: RegisterDto = {
        email: 'pw3@test.com',
        password: 'NoNumbersHere!',
        phone: '+15551234567',
        tosAccepted: true,
        tosConsentVersion: 'register-v1',
      };

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });

    it('rejects a password with no special character', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const dto: RegisterDto = {
        email: 'pw4@test.com',
        password: 'NoSpecialChar1',
        phone: '+15551234567',
        tosAccepted: true,
        tosConsentVersion: 'register-v1',
      };

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });

    it('rejects a password shorter than 8 characters', async () => {
      usersRepository.findOne.mockResolvedValue(null);

      const dto: RegisterDto = {
        email: 'pw5@test.com',
        password: 'Sh0rt!',
        phone: '+15551234567',
        tosAccepted: true,
        tosConsentVersion: 'register-v1',
      };

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });

    it('accepts a strong password', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      const createdUser = { id: 'u1', email: 'pw6@test.com', role: 'customer' };
      usersRepository.create.mockReturnValue(createdUser);
      usersRepository.save.mockResolvedValue(createdUser);

      const dto: RegisterDto = {
        email: 'pw6@test.com',
        password: 'Str0ngP@ss!',
        phone: '+15551234567',
        tosAccepted: true,
        tosConsentVersion: 'register-v1',
      };

      const result = await service.register(dto);
      expect(result.success).toBe(true);
    });
  });

  // ═════════════════════════════════════════════════════════════════════
  // 3. ACCOUNT LOCKOUT
  // ═════════════════════════════════════════════════════════════════════
  describe('Account lockout', () => {
    it('locks the account after 5 failed login attempts', async () => {
      const user = await createMockUser({ failedLoginAttempts: 4 });

      // recordFailedLogin is private — access via bracket notation
      await (service as any).recordFailedLogin(user);

      expect(usersRepository.update).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({
          failedLoginAttempts: 5,
          accountLocked: true,
          lockoutExpiresAt: expect.any(Date),
        }),
      );
    });

    it('does not lock the account before 5 failed attempts', async () => {
      const user = await createMockUser({ failedLoginAttempts: 2 });

      await (service as any).recordFailedLogin(user);

      expect(usersRepository.update).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({
          failedLoginAttempts: 3,
          accountLocked: false,
          lockoutExpiresAt: null,
        }),
      );
    });

    it('prevents login for a locked account even with correct password', async () => {
      const futureDate = new Date(Date.now() + 15 * 60 * 1000); // 15 min in future
      const lockedUser = await createMockUser({
        accountLocked: true,
        lockoutExpiresAt: futureDate,
      });
      usersRepository.findOne.mockResolvedValue(lockedUser);

      await expect(
        service.validateUser('test@example.com', 'StrongP@ss1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('returns null when user does not exist', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      providersRepository.findOne.mockResolvedValue(null);

      const result = await service.validateUser('nobody@test.com', 'anypassword');
      expect(result).toBeNull();
    });
  });

  // ═════════════════════════════════════════════════════════════════════
  // 4. PHONE OTP VERIFICATION
  // ═════════════════════════════════════════════════════════════════════
  describe('phone OTP verification', () => {
    it('normalizes the account phone, stores a bounded OTP, and sends it through Telnyx', async () => {
      const user = await createMockUser({ phone: '(555) 123-4567' });
      usersRepository.findOne.mockResolvedValue(user);
      usersRepository.update.mockResolvedValue(true);

      const result = await service.sendPhoneOtp(user.id);

      expect(result.success).toBe(true);
      expect(usersRepository.update).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({
          phone: '+15551234567',
          phoneOtpCode: expect.stringMatching(/^\d{6}$/),
          phoneOtpExpires: expect.any(Date),
          phoneOtpAttempts: 0,
        }),
      );
      expect(telnyxService.sendOTP).toHaveBeenCalledWith('+15551234567', expect.stringMatching(/^\d{6}$/));
    });

    it('rejects sending a phone OTP when the stored phone cannot be normalized', async () => {
      const user = await createMockUser({ phone: '12345' });
      usersRepository.findOne.mockResolvedValue(user);

      await expect(service.sendPhoneOtp(user.id)).rejects.toThrow(BadRequestException);
      expect(telnyxService.sendOTP).not.toHaveBeenCalled();
    });

    it('marks phoneVerified and phoneVerifiedAt after a correct code', async () => {
      const user = await createMockUser({
        phone: '+15551234567',
        phoneOtpCode: '123456',
        phoneOtpExpires: new Date(Date.now() + 60000),
        phoneOtpAttempts: 0,
      });
      const queryBuilder = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      usersRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      usersRepository.update.mockResolvedValue(true);

      const result = await service.verifyPhoneOtp(user.id, '123456');

      expect(result.success).toBe(true);
      expect(usersRepository.update).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({
          phoneOtpCode: null,
          phoneOtpExpires: null,
          phoneOtpAttempts: 0,
          phoneVerified: true,
          phoneVerifiedAt: expect.any(Date),
        }),
      );
      expect(activitiesService.createActivity).toHaveBeenCalledWith(
        user.id,
        'phone_verified',
        'User verified phone number',
        { phone: '+15551234567' },
      );
    });

    it('increments attempts and rejects an incorrect phone code', async () => {
      const user = await createMockUser({
        phone: '+15551234567',
        phoneOtpCode: '123456',
        phoneOtpExpires: new Date(Date.now() + 60000),
        phoneOtpAttempts: 2,
      });
      const queryBuilder = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      usersRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      usersRepository.update.mockResolvedValue(true);

      await expect(service.verifyPhoneOtp(user.id, '000000')).rejects.toThrow(UnauthorizedException);
      expect(usersRepository.update).toHaveBeenCalledWith(user.id, { phoneOtpAttempts: 3 });
    });
  });


  // ═════════════════════════════════════════════════════════════════════
  // 5. ACCOUNT ERASURE / RESET SESSION INVALIDATION
  // ═════════════════════════════════════════════════════════════════════
  describe('account erasure lifecycle', () => {
    it('scrubs direct PII, frees the email, revokes refresh sessions, and removes passkeys', async () => {
      const user = await createMockUser({ emailVerified: true });
      usersRepository.findOne.mockResolvedValue(user);
      usersRepository.update.mockResolvedValue(true);
      refreshTokensRepository.update.mockResolvedValue(true);

      const result = await service.deleteAccount(user.id);

      expect(result.success).toBe(true);
      expect(usersRepository.update).toHaveBeenCalledWith(
        user.id,
        expect.objectContaining({
          email: `deleted-${user.id}@deleted.settleinpeace.com`,
          password: null,
          firstName: null,
          lastName: null,
          phone: null,
          emailVerified: false,
          resetToken: null,
          otpCode: null,
          passkeyCredentialId: null,
          deletedAt: expect.any(Date),
        }),
      );
      expect(refreshTokensRepository.update).toHaveBeenCalledWith(
        { userId: user.id },
        { revokedAt: expect.any(Date) },
      );
      expect(webAuthnService.removeAllCredentials).toHaveBeenCalledWith(user.id);
      expect(activitiesService.redactUserPii).toHaveBeenCalledWith(user.id);
      expect(activitiesService.createActivity).toHaveBeenCalledWith(
        user.id,
        'account_deleted',
        'User deleted their account',
      );
    });

    it('rejects a weak password during password reset', async () => {
      const user = await createMockUser({
        resetToken: 'reset-token',
        resetTokenExpires: new Date(Date.now() + 60000),
      });
      usersRepository.findOne.mockResolvedValue(user);

      await expect(service.resetPassword({
        token: 'reset-token',
        password: 'weakpass',
        confirmPassword: 'weakpass',
      })).rejects.toThrow(BadRequestException);
      expect(usersRepository.update).not.toHaveBeenCalled();
      expect(refreshTokensRepository.update).not.toHaveBeenCalled();
    });

    it('updates only submitted profile fields', async () => {
      const user = await createMockUser({ firstName: 'Before', phone: '+15551234567' });
      usersRepository.findOne.mockResolvedValue(user);
      usersRepository.update.mockResolvedValue(true);

      await service.updateProfile(user.id, { firstName: 'After' });

      expect(usersRepository.update).toHaveBeenCalledWith(user.id, { firstName: 'After' });
    });

    it('allows a blank profile phone to clear the number and verification state', async () => {
      const user = await createMockUser({ phone: '+15551234567', phoneVerified: true });
      usersRepository.findOne.mockResolvedValue(user);
      usersRepository.update.mockResolvedValue(true);

      await service.updateProfile(user.id, { phone: '' });

      expect(usersRepository.update).toHaveBeenCalledWith(user.id, expect.objectContaining({
        phone: null,
        phoneVerified: false,
        phoneVerifiedAt: null,
      }));
    });

    it('revokes refresh sessions after a successful password reset', async () => {
      const user = await createMockUser({
        resetToken: 'reset-token',
        resetTokenExpires: new Date(Date.now() + 60000),
      });
      usersRepository.findOne.mockResolvedValue(user);
      usersRepository.update.mockResolvedValue(true);
      refreshTokensRepository.update.mockResolvedValue(true);

      const result = await service.resetPassword({
        token: 'reset-token',
        password: 'NewStrongP@ss1',
        confirmPassword: 'NewStrongP@ss1',
      });

      expect(result.success).toBe(true);
      expect(refreshTokensRepository.update).toHaveBeenCalledWith(
        { userId: user.id },
        { revokedAt: expect.any(Date) },
      );
    });
  });

});
