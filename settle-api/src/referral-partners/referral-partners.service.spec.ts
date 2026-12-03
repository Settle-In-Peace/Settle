import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ReferralPartnersService } from './referral-partners.service';
import { ReferralPartner, PartnerVertical } from './entities/referral-partner.entity';
import { Referral, ReferralStatus } from './entities/referral.entity';

const repo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((x) => x),
  save: jest.fn(async (x) => x),
});

describe('ReferralPartnersService', () => {
  let service: ReferralPartnersService;
  let partnersRepo: ReturnType<typeof repo>;
  let referralsRepo: ReturnType<typeof repo>;

  beforeEach(async () => {
    partnersRepo = repo();
    referralsRepo = repo();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ReferralPartnersService,
        { provide: getRepositoryToken(ReferralPartner), useValue: partnersRepo },
        { provide: getRepositoryToken(Referral), useValue: referralsRepo },
      ],
    }).compile();
    service = moduleRef.get(ReferralPartnersService);
  });

  it('signup generates a SIP- code and referral path', async () => {
    partnersRepo.findOne.mockResolvedValue(null);
    const out = await service.signupPartner('u1', {
      businessName: 'Metro Auto Sales',
      vertical: PartnerVertical.AUTO_DEALER,
    });
    expect(out.referralCode).toMatch(/^SIP-[A-Z2-9]{6}$/);
    expect(out.referralPath).toBe(`/r/${out.referralCode}`);
  });

  it('signup rejects double registration', async () => {
    partnersRepo.findOne.mockResolvedValue({ id: 'p1' });
    await expect(
      service.signupPartner('u1', { businessName: 'X', vertical: PartnerVertical.OTHER }),
    ).rejects.toThrow(ConflictException);
  });

  it('trackCode returns only business name + vertical', async () => {
    partnersRepo.findOne.mockResolvedValue({
      businessName: 'Metro Auto',
      vertical: PartnerVertical.AUTO_DEALER,
      status: 'active',
      contactName: 'secret',
    });
    const out = await service.trackCode('sip-abc123');
    expect(out).toEqual({ businessName: 'Metro Auto', vertical: 'auto_dealer' });
    expect((out as any).contactName).toBeUndefined();
  });

  it('trackCode 404s inactive partners', async () => {
    partnersRepo.findOne.mockResolvedValue({ status: 'suspended' });
    await expect(service.trackCode('SIP-XXX')).rejects.toThrow(NotFoundException);
  });

  it('attach is idempotent per consumer', async () => {
    partnersRepo.findOne.mockResolvedValue({ id: 'p1', status: 'active' });
    referralsRepo.findOne.mockResolvedValue({ id: 'r1' });
    const out = await service.attachConsumer('SIP-ABC', 'consumer-1', { consentToShare: true });
    expect(out.duplicate).toBe(true);
    expect(referralsRepo.save).not.toHaveBeenCalled();
  });

  it('dashboard hides non-consented consumers in anonymous count', async () => {
    partnersRepo.findOne.mockResolvedValue({
      id: 'p1', userId: 'u1', businessName: 'B', vertical: 'auto_dealer', referralCode: 'SIP-XYZ', status: 'active',
    });
    referralsRepo.find.mockResolvedValue([
      { consumerFirstName: 'Ana', consentToShare: true, status: 'letters_sent', milestones: [], createdAt: new Date() },
      { consumerFirstName: 'Bob', consentToShare: false, status: 'registered', milestones: [], createdAt: new Date() },
    ]);
    const dash = await service.dashboard('u1');
    expect(dash.referrals).toHaveLength(1);
    expect(dash.referrals[0].firstName).toBe('Ana');
    expect(dash.totals.anonymous).toBe(1);
    expect(dash.totals.referrals).toBe(2);
  });

  it('recordMilestone only advances forward', async () => {
    const r = {
      status: ReferralStatus.LETTERS_SENT,
      milestones: [],
    };
    referralsRepo.find.mockResolvedValue([r]);
    await service.recordMilestone('c1', ReferralStatus.DEBTS_TRACKED);
    expect(referralsRepo.save).not.toHaveBeenCalled();
    await service.recordMilestone('c1', ReferralStatus.CREDIT_READY);
    expect(referralsRepo.save).toHaveBeenCalled();
    expect(r.status).toBe(ReferralStatus.CREDIT_READY);
  });

  it('recordMilestone never throws on repo failure', async () => {
    referralsRepo.find.mockRejectedValue(new Error('db down'));
    await expect(service.recordMilestone('c1', ReferralStatus.CREDIT_READY)).resolves.toBeUndefined();
  });
});
