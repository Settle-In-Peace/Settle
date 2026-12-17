import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ReferralPartnersService } from './referral-partners.service';
import { ReferralPartner, PartnerVertical } from './entities/referral-partner.entity';
import { Referral, ReferralStatus } from './entities/referral.entity';
import { ReferralMilestone } from './entities/referral-milestone.entity';
import { SalesRep } from './entities/sales-rep.entity';
import { RepCommission } from './entities/rep-commission.entity';

const repo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  count: jest.fn(),
  create: jest.fn((x) => x),
  save: jest.fn(async (x) => x),
});

describe('ReferralPartnersService', () => {
  let service: ReferralPartnersService;
  let partnersRepo: ReturnType<typeof repo>;
  let referralsRepo: ReturnType<typeof repo>;
  let milestonesRepo: ReturnType<typeof repo>;
  let salesRepsRepo: ReturnType<typeof repo>;
  let commissionsRepo: ReturnType<typeof repo>;

  beforeEach(async () => {
    partnersRepo = repo();
    referralsRepo = repo();
    milestonesRepo = repo();
    salesRepsRepo = repo();
    commissionsRepo = repo();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ReferralPartnersService,
        { provide: getRepositoryToken(ReferralPartner), useValue: partnersRepo },
        { provide: getRepositoryToken(Referral), useValue: referralsRepo },
        { provide: getRepositoryToken(ReferralMilestone), useValue: milestonesRepo },
        { provide: getRepositoryToken(SalesRep), useValue: salesRepsRepo },
        { provide: getRepositoryToken(RepCommission), useValue: commissionsRepo },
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

  it('signup with a valid rep code stores attribution and a zero-cent pending ledger entry', async () => {
    partnersRepo.findOne.mockResolvedValue(null);
    partnersRepo.save.mockImplementation(async (x) => ({ ...x, id: 'p1' }));
    salesRepsRepo.findOne.mockResolvedValue({ id: 'rep1', repCode: 'REID01', active: true });
    const out = await service.signupPartner('u1', {
      businessName: 'Metro Auto Sales',
      vertical: PartnerVertical.AUTO_DEALER,
      recruitingRepCode: 'reid01',
    });
    expect(out.recruitingRepCode).toBe('REID01');
    expect(commissionsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        repId: 'rep1',
        partnerId: 'p1',
        type: 'signup_bounty',
        amountCents: 0,
        status: 'pending',
      }),
    );
  });

  it('signup rejects an unknown rep code', async () => {
    partnersRepo.findOne.mockResolvedValue(null);
    salesRepsRepo.findOne.mockResolvedValue(null);
    await expect(
      service.signupPartner('u1', {
        businessName: 'Metro Auto Sales',
        vertical: PartnerVertical.AUTO_DEALER,
        recruitingRepCode: 'NOPE01',
      }),
    ).rejects.toThrow('Rep code not recognized');
    expect(partnersRepo.save).not.toHaveBeenCalled();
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
    referralsRepo.findOne.mockResolvedValue({ id: 'r1', consentToShare: true });
    const out = await service.attachConsumer('SIP-ABC', 'consumer-1', { consentToShare: true });
    expect(out.duplicate).toBe(true);
    expect(referralsRepo.save).not.toHaveBeenCalled();
  });

  it('repeat attach can upgrade private linkage to consent but never silently revokes', async () => {
    partnersRepo.findOne.mockResolvedValue({ id: 'p1', status: 'active' });
    const existing = { id: 'r1', consentToShare: false };
    referralsRepo.findOne.mockResolvedValue(existing);
    const granted = await service.attachConsumer('SIP-ABC', 'consumer-1', { consentToShare: true });
    expect(granted.consentToShare).toBe(true);
    expect(referralsRepo.save).toHaveBeenCalledTimes(1);

    referralsRepo.save.mockClear();
    existing.consentToShare = true;
    const unchanged = await service.attachConsumer('SIP-ABC', 'consumer-1', { consentToShare: false });
    expect(unchanged.consentToShare).toBe(true);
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

  it('partner referrals expose consented milestone rows only', async () => {
    partnersRepo.findOne.mockResolvedValue({
      id: 'p1', userId: 'partner-user', businessName: 'B', vertical: 'auto_dealer', referralCode: 'SIP-XYZ', status: 'active',
    });
    referralsRepo.find.mockResolvedValue([
      {
        id: 'r1', partnerId: 'p1', consumerUserId: 'c1', consumerFirstName: 'Ana', consentToShare: true,
        balance: 9999, createdAt: new Date('2026-01-01'),
      },
    ]);
    milestonesRepo.find.mockResolvedValue([
      {
        id: 'm1', referralId: 'r1', partnerId: 'p1', userId: 'c1', type: 'items_deleted',
        metadata: { totalDeleted: 2 }, createdAt: new Date('2026-01-02'),
      },
    ]);
    const out = await service.listPartnerReferrals('partner-user');
    expect(out.referrals).toHaveLength(1);
    expect(out.referrals[0].displayName).toBe('Ana');
    expect(out.referrals[0].milestones[0]).toMatchObject({ type: 'items_deleted', metadata: { totalDeleted: 2 } });
    expect(JSON.stringify(out.referrals[0])).not.toMatch(/balance|score|9999|creditor/);
  });

  it('consumer can revoke progress sharing with audit timestamps', async () => {
    const referral = {
      id: 'r1', consumerUserId: 'c1', consentToShare: true,
      consentGrantedAt: new Date('2026-01-01'), consentRevokedAt: undefined, consentUpdatedAt: undefined,
    };
    referralsRepo.findOne.mockResolvedValue(referral);
    const out = await service.setConsumerSharing('c1', 'r1', false);
    expect(out.consentToShare).toBe(false);
    expect(out.consentRevokedAt).toBeInstanceOf(Date);
    expect(referralsRepo.save).toHaveBeenCalledWith(referral);
  });
});
