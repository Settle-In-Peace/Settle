import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  evaluateFundingEligibility,
  extractLowestScore,
  FundingService,
  matchFundingLenders,
  revenueRangeFloor,
} from './funding.service';
import { BusinessAddressType, BusinessFundingIntake } from './entities/business-funding-intake.entity';
import {
  FundingCompensationModel,
  FundingLender,
  FundingProductType,
} from './entities/funding-lender.entity';

const intake = (overrides: Partial<BusinessFundingIntake> = {}): BusinessFundingIntake => ({
  id: 'intake-1',
  userId: 'user-1',
  legalBusinessName: 'Example Services LLC',
  ein: '123456789',
  entityType: 'llc',
  state: 'FL',
  monthsInBusiness: 24,
  monthlyRevenueRange: '10k_25k',
  industry: 'professional_services',
  hasBusinessBankAccount: true,
  businessAddressType: BusinessAddressType.BUSINESS,
  amountSought: 50000,
  useOfFunds: 'Inventory and business equipment',
  existingBusinessCreditLines: null,
  businessPurposeAttestedAt: new Date('2026-01-01T00:00:00Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const lender = (overrides: Partial<FundingLender> = {}): FundingLender => ({
  id: overrides.id || 'lender-1',
  name: 'Example Lender',
  productTypes: [FundingProductType.BUSINESS_CARD],
  minCreditScore: 640,
  minTimeInBusinessMonths: 12,
  minMonthlyRevenue: 8000,
  compensationModel: FundingCompensationModel.LENDER_PAID_FLAT,
  referralLinkPattern: 'https://partner.example/apply/{applicationId}',
  repContact: null,
  vettingNotes: null,
  active: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe('funding eligibility', () => {
  it('requires VIP membership, threshold score, intake, and attestation', () => {
    const ok = evaluateFundingEligibility({ vipTier: 'vip', intake: intake(), score: 640, threshold: 640 });
    expect(ok.eligible).toBe(true);
    expect(ok.missing).toEqual([]);

    const nonVip = evaluateFundingEligibility({ vipTier: null, intake: intake(), score: 700, threshold: 640 });
    expect(nonVip.eligible).toBe(false);
    expect(nonVip.missing).toContain('vip_membership');

    const lowScore = evaluateFundingEligibility({ vipTier: 'vip', intake: intake(), score: 639, threshold: 640 });
    expect(lowScore.eligible).toBe(false);
    expect(lowScore.missing).toContain('credit_score_threshold');
  });

  it('does not unlock when intake is missing or unattested', () => {
    const noIntake = evaluateFundingEligibility({ vipTier: 'vip', intake: null, score: 700, threshold: 640 });
    expect(noIntake.eligible).toBe(false);
    expect(noIntake.missing).toEqual(expect.arrayContaining(['business_intake', 'business_purpose_attestation']));

    const unattested = evaluateFundingEligibility({
      vipTier: 'vip',
      intake: intake({ businessPurposeAttestedAt: null }),
      score: 700,
      threshold: 640,
    });
    expect(unattested.eligible).toBe(false);
    expect(unattested.missing).toContain('business_purpose_attestation');
  });

  it('extracts the lowest valid bureau score conservatively', () => {
    expect(extractLowestScore({ scores: { experian: 701, equifax: 668, transunion: 690 } })).toBe(668);
    expect(extractLowestScore({ scores: { experian: null, equifax: 642 } })).toBe(642);
    expect(extractLowestScore({ scores: { experian: '701', equifax: 668 } })).toBe(668);
    expect(extractLowestScore({ scores: { experian: 899 } })).toBeNull();
    expect(extractLowestScore({})).toBeNull();
  });
});

describe('deterministic lender matching', () => {
  it('filters out lenders whose published minimums are not met', () => {
    const matches = matchFundingLenders({
      lenders: [
        lender({ id: 'passes', name: 'Passes' }),
        lender({ id: 'score-fails', name: 'Score Fails', minCreditScore: 720 }),
        lender({ id: 'time-fails', name: 'Time Fails', minTimeInBusinessMonths: 36 }),
        lender({ id: 'revenue-fails', name: 'Revenue Fails', minMonthlyRevenue: 20000 }),
      ],
      intake: intake(),
      score: 680,
    });
    expect(matches.map((m) => m.lender.id)).toEqual(['passes']);
    expect(matches[0].fitNotes.join(' ')).toContain('approval is the lender');
  });

  it('uses the lower bound of a revenue range conservatively', () => {
    expect(revenueRangeFloor('10k_25k')).toBe(10000);
    const atFloor = matchFundingLenders({
      lenders: [lender({ minMonthlyRevenue: 10000 })],
      intake: intake({ monthlyRevenueRange: '10k_25k' }),
      score: 680,
    });
    const uncertainBelowFloor = matchFundingLenders({
      lenders: [lender({ minMonthlyRevenue: 10000 })],
      intake: intake({ monthlyRevenueRange: '5k_10k' }),
      score: 680,
    });
    expect(atFloor).toHaveLength(1);
    expect(uncertainBelowFloor).toHaveLength(0);
  });

  it('ranks product fit deterministically and never implies approval', () => {
    const matches = matchFundingLenders({
      lenders: [
        lender({ id: 'card', productTypes: [FundingProductType.BUSINESS_CARD] }),
        lender({ id: 'term', productTypes: [FundingProductType.TERM_LOAN] }),
      ],
      intake: intake({ amountSought: 40000 }),
      score: 700,
    });
    expect(matches[0].lender.id).toBe('card');
    expect(matches[0].fitNotes.some((n) => /approval is the lender.?s decision/i.test(n))).toBe(true);
  });
});

describe('business-purpose attestation enforcement', () => {
  const emptyRepo = () => ({
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((x) => x),
    save: jest.fn(async (x) => x),
  });

  it('gates intake writes behind VIP membership', async () => {
    const users = emptyRepo();
    users.findOne.mockResolvedValue({ id: 'user-1', vipTier: null });
    const service = new FundingService(
      users as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
    );
    await expect(
      service.upsertIntake('user-1', {
        legalBusinessName: 'Example Services LLC',
        ein: '12-3456789',
        entityType: 'llc',
        state: 'FL',
        monthsInBusiness: 24,
        monthlyRevenueRange: '10k_25k',
        industry: 'professional_services',
        hasBusinessBankAccount: true,
        businessAddressType: BusinessAddressType.BUSINESS,
        amountSought: 50000,
        useOfFunds: 'Inventory',
        businessPurposeAttestation: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects intake submission without an affirmative attestation', async () => {
    const users = emptyRepo();
    users.findOne.mockResolvedValue({ id: 'user-1', vipTier: 'vip' });
    const service = new FundingService(
      users as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
      emptyRepo() as any,
    );
    await expect(
      service.upsertIntake('user-1', {
        legalBusinessName: 'Example Services LLC',
        ein: '12-3456789',
        entityType: 'llc',
        state: 'FL',
        monthsInBusiness: 24,
        monthlyRevenueRange: '10k_25k',
        industry: 'professional_services',
        hasBusinessBankAccount: true,
        businessAddressType: BusinessAddressType.BUSINESS,
        amountSought: 50000,
        useOfFunds: 'Inventory',
        businessPurposeAttestation: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
