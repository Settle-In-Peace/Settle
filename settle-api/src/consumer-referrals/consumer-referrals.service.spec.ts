import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConsumerReferralsService } from './consumer-referrals.service';
import { ConsumerReferralCode } from './entities/consumer-referral-code.entity';
import { ConsumerReferral, ConsumerReferralStatus } from './entities/consumer-referral.entity';

const repo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((x) => x),
  save: jest.fn(async (x) => ({ id: x.id || 'row-1', ...x })),
});

describe('ConsumerReferralsService', () => {
  let service: ConsumerReferralsService;
  let codesRepo: ReturnType<typeof repo>;
  let referralsRepo: ReturnType<typeof repo>;

  beforeEach(async () => {
    codesRepo = repo();
    referralsRepo = repo();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ConsumerReferralsService,
        { provide: getRepositoryToken(ConsumerReferralCode), useValue: codesRepo },
        { provide: getRepositoryToken(ConsumerReferral), useValue: referralsRepo },
      ],
    }).compile();
    service = moduleRef.get(ConsumerReferralsService);
  });

  it('creates a stable member code and honest stats link', async () => {
    codesRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    referralsRepo.find.mockResolvedValue([
      { status: 'clicked' },
      { status: 'signed_up', referredUserId: 'u2' },
      { status: 'activated', referredUserId: 'u3' },
    ]);
    const out = await service.getMine('user-1');
    expect(out.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(out.link).toBe(`https://settleinpeace.com/?ref=${out.code}`);
    expect(out.stats).toEqual({ clicks: 3, signedUp: 2, activated: 1 });
  });

  it('records a public click against the code owner', async () => {
    codesRepo.findOne.mockResolvedValue({ userId: 'owner-1', referralCode: 'ABC12345' });
    const out = await service.trackClick('abc12345');
    expect(out.ok).toBe(true);
    expect(referralsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        referrerUserId: 'owner-1',
        referralCode: 'ABC12345',
        status: 'clicked',
      }),
    );
  });

  it('links the exact click row when clickId is present', async () => {
    codesRepo.findOne.mockResolvedValue({ userId: 'owner-1', referralCode: 'ABC12345' });
    referralsRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'click-1', referralCode: 'ABC12345', status: 'clicked' });
    const clickUuid = '123e4567-e89b-42d3-a456-426614174000';
    const out = await service.attachReferredUser('ABC12345', 'user-2', clickUuid);
    expect(out.attached).toBe(true);
    expect(referralsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ConsumerReferralStatus.SIGNED_UP, referredUserId: 'user-2' }),
    );
  });

  it('activation is idempotent and best-effort', async () => {
    const row = { status: 'signed_up', activatedAt: null };
    referralsRepo.findOne.mockResolvedValue(row);
    await service.markActivated('user-2');
    expect(row.status).toBe(ConsumerReferralStatus.ACTIVATED);
    expect(row.activatedAt).toBeInstanceOf(Date);
    await expect(service.markActivated('user-2')).resolves.toBeUndefined();
  });
});
