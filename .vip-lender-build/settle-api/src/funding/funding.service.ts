import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, IsNull, MoreThan, Not, Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { CreditMonitorSnapshot } from '../credit-monitoring/entities/credit-monitor-snapshot.entity';
import { CardClick } from '../card-offers/entities/card-click.entity';
import {
  BusinessFundingIntake,
} from './entities/business-funding-intake.entity';
import {
  FundingCompensationModel,
  FundingLender,
  FundingProductType,
} from './entities/funding-lender.entity';
import {
  FundingApplication,
  FundingApplicationStatus,
} from './entities/funding-application.entity';
import { FundingDisclosureAcknowledgment } from './entities/funding-disclosure-acknowledgment.entity';
import { BusinessIntakeDto } from './dto/business-intake.dto';
import { LenderAdminDto, UpdateLenderAdminDto } from './dto/lender-admin.dto';

export const FUNDING_DISCLOSURE_VERSION = 'phase1-generic-v1';
export const FUNDING_COMPENSATION_DISCLOSURE =
  'Settle In Peace may receive compensation from lending partners when you are approved or funded. This never changes your terms or costs you extra.';

export interface CreditScoreEvidence {
  score: number | null;
  source: 'credit_monitoring' | 'report_import' | null;
  asOf: string | null;
  basis: string | null;
}

export interface FundingEligibility {
  vip: boolean;
  scoreThreshold: number;
  score: number | null;
  scoreSource: CreditScoreEvidence['source'];
  scoreAsOf: string | null;
  scoreBasis: string | null;
  intakeCompleted: boolean;
  attested: boolean;
  eligible: boolean;
  missing: string[];
}

const REVENUE_RANGE_FLOOR: Record<string, number> = {
  under_5k: 0,
  '5k_10k': 5000,
  '10k_25k': 10000,
  '25k_50k': 25000,
  '50k_100k': 50000,
  '100k_plus': 100000,
};

export function fundingScoreThreshold(): number {
  const parsed = Number.parseInt(process.env.FUNDING_MIN_CREDIT_SCORE || '640', 10);
  return Number.isFinite(parsed) && parsed >= 300 && parsed <= 850 ? parsed : 640;
}

/** Conservative score rule: where a report prints several bureau scores, the
 * lowest printed score controls eligibility. That avoids sending a lender an
 * applicant who only clears the bar on one bureau file. */
export function extractLowestScore(bureauData: unknown): number | null {
  const scores = (bureauData as { scores?: Record<string, unknown> } | undefined)?.scores;
  if (!scores || typeof scores !== 'object') return null;
  const values = Object.values(scores)
    .map((v) => {
      if (typeof v === 'number') return v;
      if (typeof v === 'string' && /^\d{3}$/.test(v.trim())) return Number(v.trim());
      return null;
    })
    .filter((v): v is number => typeof v === 'number' && v >= 300 && v <= 850);
  return values.length ? Math.min(...values) : null;
}

export function evaluateFundingEligibility(input: {
  vipTier?: string | null;
  intake?: BusinessFundingIntake | null;
  score: number | null;
  threshold?: number;
}): FundingEligibility {
  const threshold = input.threshold ?? fundingScoreThreshold();
  const vip = input.vipTier === 'vip';
  const intakeCompleted = Boolean(input.intake);
  const attested = Boolean(input.intake?.businessPurposeAttestedAt);
  const scoreOk = input.score != null && input.score >= threshold;
  const missing: string[] = [];
  if (!vip) missing.push('vip_membership');
  if (input.score == null) missing.push('credit_score');
  else if (!scoreOk) missing.push('credit_score_threshold');
  if (!intakeCompleted) missing.push('business_intake');
  if (!attested) missing.push('business_purpose_attestation');
  return {
    vip,
    scoreThreshold: threshold,
    score: input.score,
    scoreSource: null,
    scoreAsOf: null,
    scoreBasis: null,
    intakeCompleted,
    attested,
    eligible: vip && scoreOk && intakeCompleted && attested,
    missing,
  };
}

export function revenueRangeFloor(range?: string | null): number {
  return REVENUE_RANGE_FLOOR[range || ''] ?? 0;
}

function productFitPoints(types: FundingProductType[], amountSought: number, monthsInBusiness: number): { points: number; note: string | null } {
  if (types.includes(FundingProductType.BUSINESS_CARD) && amountSought <= 75000) {
    return { points: 30, note: 'Business-card fit: the amount sought is within the usual smaller-ticket card range.' };
  }
  if (types.includes(FundingProductType.LINE_OF_CREDIT) && amountSought <= 250000) {
    return { points: 26, note: 'Line-of-credit fit: flexible access can match this funding size.' };
  }
  if (types.includes(FundingProductType.TERM_LOAN) && amountSought > 50000) {
    return { points: 24, note: 'Term-loan fit: the amount sought is large enough for a fixed-term product.' };
  }
  if (types.includes(FundingProductType.SBA_ADJACENT) && monthsInBusiness >= 24) {
    return { points: 20, note: 'SBA-adjacent fit: the business has the operating history these programs usually weigh heavily.' };
  }
  return { points: 8, note: null };
}

export function matchFundingLenders(input: {
  lenders: FundingLender[];
  intake: BusinessFundingIntake;
  score: number;
}) {
  const revenueFloor = revenueRangeFloor(input.intake.monthlyRevenueRange);
  const rows = input.lenders.map((lender) => {
    const failures: string[] = [];
    if (lender.minCreditScore != null && input.score < lender.minCreditScore) {
      failures.push(`score below ${lender.minCreditScore} minimum`);
    }
    if (
      lender.minTimeInBusinessMonths != null &&
      input.intake.monthsInBusiness < lender.minTimeInBusinessMonths
    ) {
      failures.push(`time in business below ${lender.minTimeInBusinessMonths} months`);
    }
    if (lender.minMonthlyRevenue != null && revenueFloor < lender.minMonthlyRevenue) {
      failures.push(`monthly revenue range may be below $${lender.minMonthlyRevenue.toLocaleString()}`);
    }
    const fit = productFitPoints(
      lender.productTypes || [],
      input.intake.amountSought,
      input.intake.monthsInBusiness,
    );
    const compensationPoints = lender.compensationModel === FundingCompensationModel.FALLBACK_SUCCESS_FEE ? 0 : 5;
    const rankScore = fit.points + compensationPoints;
    const fitNotes = failures.length
      ? []
      : [
          lender.minCreditScore != null ? `Meets the stated ${lender.minCreditScore}+ credit-score criterion.` : 'No minimum credit-score criterion is published in the catalog.',
          lender.minTimeInBusinessMonths != null ? `Meets the stated ${lender.minTimeInBusinessMonths}-month time-in-business criterion.` : 'No minimum time-in-business criterion is published in the catalog.',
          lender.minMonthlyRevenue != null ? `Your selected revenue range clears the stated $${lender.minMonthlyRevenue.toLocaleString()}/month floor.` : 'No monthly-revenue floor is published in the catalog.',
          ...(fit.note ? [fit.note] : []),
          'Criteria matching is not approval — approval is the lender\'s decision.',
        ];
    return {
      lender,
      eligible: failures.length === 0,
      failures,
      rankScore,
      fitNotes,
    };
  });
  return rows
    .filter((row) => row.eligible)
    .sort((a, b) => b.rankScore - a.rankScore || a.lender.name.localeCompare(b.lender.name));
}

@Injectable()
export class FundingService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(BusinessFundingIntake)
    private readonly intakes: Repository<BusinessFundingIntake>,
    @InjectRepository(FundingLender)
    private readonly lenders: Repository<FundingLender>,
    @InjectRepository(FundingApplication)
    private readonly applications: Repository<FundingApplication>,
    @InjectRepository(FundingDisclosureAcknowledgment)
    private readonly acknowledgments: Repository<FundingDisclosureAcknowledgment>,
    @InjectRepository(ReportImport)
    private readonly reportImports: Repository<ReportImport>,
    @InjectRepository(CreditMonitorEnrollment)
    private readonly monitorEnrollments: Repository<CreditMonitorEnrollment>,
    @InjectRepository(CreditMonitorSnapshot)
    private readonly monitorSnapshots: Repository<CreditMonitorSnapshot>,
    @InjectRepository(CardClick)
    private readonly clicks: Repository<CardClick>,
  ) {}

  async resolveCreditScore(userId: string): Promise<CreditScoreEvidence> {
    const enrollments = await this.monitorEnrollments.find({ where: { userId }, select: ['id'] });
    let monitoring: CreditScoreEvidence | null = null;
    if (enrollments.length) {
      const snapshot = await this.monitorSnapshots.findOne({
        where: {
          enrollmentId: In(enrollments.map((e) => e.id)),
          score: Not(IsNull()),
        },
        order: { pulledAt: 'DESC' },
      });
      if (snapshot?.score != null) {
        monitoring = {
          score: snapshot.score,
          source: 'credit_monitoring',
          asOf: snapshot.pulledAt?.toISOString?.() || null,
          basis: `Latest credit-monitoring snapshot${snapshot.bureau ? ` (${snapshot.bureau})` : ''}${snapshot.scoreModel ? `, ${snapshot.scoreModel}` : ''}`,
        };
      }
    }

    const imports = await this.reportImports.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 10,
    });
    const scoredImport = imports
      .map((row) => ({ row, score: extractLowestScore(row.bureauData) }))
      .find((row) => row.score != null);
    const imported: CreditScoreEvidence | null = scoredImport
      ? {
          score: scoredImport.score,
          source: 'report_import',
          asOf: scoredImport.row.createdAt?.toISOString?.() || null,
          basis: 'Lowest bureau score printed in the latest score-bearing imported report',
        }
      : null;

    if (monitoring && imported) {
      return new Date(monitoring.asOf || 0).getTime() >= new Date(imported.asOf || 0).getTime()
        ? monitoring
        : imported;
    }
    return monitoring || imported || { score: null, source: null, asOf: null, basis: null };
  }

  async getStatus(userId: string) {
    const [user, intake, scoreEvidence] = await Promise.all([
      this.users.findOne({ where: { id: userId } }),
      this.intakes.findOne({ where: { userId } }),
      this.resolveCreditScore(userId),
    ]);
    if (!user) throw new NotFoundException('User not found');
    const eligibility = evaluateFundingEligibility({
      vipTier: user.vipTier,
      intake,
      score: scoreEvidence.score,
    });
    return {
      ...eligibility,
      scoreSource: scoreEvidence.source,
      scoreAsOf: scoreEvidence.asOf,
      scoreBasis: scoreEvidence.basis,
      intake,
      disclosure: FUNDING_COMPENSATION_DISCLOSURE,
      disclosureVersion: FUNDING_DISCLOSURE_VERSION,
    };
  }

  private async requireVip(userId: string): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.vipTier !== 'vip') {
      throw new ForbiddenException({ code: 'VIP_REQUIRED', message: 'Business funding match is a VIP feature.' });
    }
    return user;
  }

  private async requireEligible(userId: string) {
    const status = await this.getStatus(userId);
    if (!status.vip) {
      throw new ForbiddenException({ code: 'VIP_REQUIRED', message: 'Business funding match is a VIP feature.' });
    }
    if (!status.eligible) {
      throw new ForbiddenException({
        code: 'FUNDING_NOT_ELIGIBLE',
        message: 'Business funding match unlocks after the credit-score threshold and business intake requirements are met.',
        missing: status.missing,
      });
    }
    return status;
  }

  async getIntake(userId: string) {
    await this.requireVip(userId);
    return this.intakes.findOne({ where: { userId } });
  }

  async upsertIntake(userId: string, dto: BusinessIntakeDto) {
    await this.requireVip(userId);
    if (dto.businessPurposeAttestation !== true) {
      throw new BadRequestException('You must attest that the funds are for business purposes only.');
    }
    let intake = await this.intakes.findOne({ where: { userId } });
    if (!intake) intake = this.intakes.create({ userId });
    Object.assign(intake, {
      legalBusinessName: dto.legalBusinessName.trim(),
      ein: dto.ein.replace(/\D/g, ''),
      entityType: dto.entityType,
      state: dto.state.trim().toUpperCase(),
      monthsInBusiness: dto.monthsInBusiness,
      monthlyRevenueRange: dto.monthlyRevenueRange,
      industry: dto.industry,
      hasBusinessBankAccount: dto.hasBusinessBankAccount,
      businessAddressType: dto.businessAddressType,
      amountSought: dto.amountSought,
      useOfFunds: dto.useOfFunds.trim(),
      existingBusinessCreditLines: dto.existingBusinessCreditLines?.trim() || null,
      businessPurposeAttestedAt: intake.businessPurposeAttestedAt || new Date(),
    });
    return this.intakes.save(intake);
  }

  async getMatches(userId: string) {
    const status = await this.requireEligible(userId);
    const intake = status.intake as BusinessFundingIntake;
    const lenders = await this.lenders.find({ where: { active: true }, order: { name: 'ASC' } });
    const matches = matchFundingLenders({ lenders, intake, score: status.score as number }).map((row) => ({
      id: row.lender.id,
      name: row.lender.name,
      productTypes: row.lender.productTypes,
      minCreditScore: row.lender.minCreditScore,
      minTimeInBusinessMonths: row.lender.minTimeInBusinessMonths,
      minMonthlyRevenue: row.lender.minMonthlyRevenue,
      fitNotes: row.fitNotes,
      rankScore: row.rankScore,
      handoffReady: Boolean(row.lender.referralLinkPattern),
    }));
    return {
      matches,
      emptyCatalog: lenders.length === 0,
      score: status.score,
      scoreThreshold: status.scoreThreshold,
      approvalNote: 'Approval is the lender\'s decision. Matching only means the published criteria fit your profile.',
    };
  }

  private assertLenderMatchesStatus(lender: FundingLender, status: any) {
    const matches = matchFundingLenders({
      lenders: [lender],
      intake: status.intake as BusinessFundingIntake,
      score: status.score as number,
    });
    if (!matches.length) {
      throw new ForbiddenException({
        code: 'LENDER_CRITERIA_NOT_MET',
        message: 'This lender does not currently match the business intake and credit-score criteria.',
      });
    }
  }

  async acknowledgeDisclosure(userId: string, lenderId: string) {
    const status = await this.requireEligible(userId);
    const lender = await this.lenders.findOne({ where: { id: lenderId, active: true } });
    if (!lender) throw new NotFoundException('Lender not found');
    this.assertLenderMatchesStatus(lender, status);
    const ack = this.acknowledgments.create({
      userId,
      lenderId,
      disclosureText: FUNDING_COMPENSATION_DISCLOSURE,
      disclosureVersion: FUNDING_DISCLOSURE_VERSION,
    });
    await this.acknowledgments.save(ack);
    return {
      acknowledged: true,
      acknowledgedAt: ack.acknowledgedAt,
      disclosure: FUNDING_COMPENSATION_DISCLOSURE,
      disclosureVersion: FUNDING_DISCLOSURE_VERSION,
    };
  }

  private buildReferralUrl(pattern: string, application: FundingApplication, lenderId: string, userId: string): string {
    const replaced = pattern
      .split('{applicationId}').join(encodeURIComponent(application.id))
      .split('{lenderId}').join(encodeURIComponent(lenderId))
      .split('{userId}').join(encodeURIComponent(userId));
    let url: URL;
    try {
      url = new URL(replaced);
    } catch {
      throw new BadRequestException('This lender referral link is not configured correctly yet.');
    }
    if (!/^https?:$/.test(url.protocol)) {
      throw new BadRequestException('This lender referral link is not configured correctly yet.');
    }
    if (!pattern.includes('{applicationId}') && !url.searchParams.has('sip_app')) {
      url.searchParams.set('sip_app', application.id);
    }
    return url.toString();
  }

  async clickLender(userId: string, lenderId: string) {
    const status = await this.requireEligible(userId);
    const lender = await this.lenders.findOne({ where: { id: lenderId, active: true } });
    if (!lender) throw new NotFoundException('Lender not found');
    this.assertLenderMatchesStatus(lender, status);
    if (!lender.referralLinkPattern) throw new NotFoundException('This lender does not have an application link configured yet.');

    // Disclosure must be fresh for the handoff, not merely acknowledged once
    // historically. Fifteen minutes covers a normal results-review session.
    const cutoff = new Date(Date.now() - 15 * 60 * 1000);
    const ack = await this.acknowledgments.findOne({
      where: { userId, lenderId, acknowledgedAt: MoreThan(cutoff) },
      order: { acknowledgedAt: 'DESC' },
    });
    if (!ack) {
      throw new ForbiddenException({
        code: 'COMPENSATION_DISCLOSURE_REQUIRED',
        message: 'Review and acknowledge the compensation disclosure before continuing to the lender.',
      });
    }

    const key = `${userId}:${lenderId}`;
    let application = await this.applications.findOne({ where: { userLenderKey: key } });
    if (!application) {
      application = this.applications.create({
        userId,
        lenderId,
        userLenderKey: key,
        status: FundingApplicationStatus.MATCHED,
        matchedAt: new Date(),
      });
      application = await this.applications.save(application);
    }

    await this.clicks.save(this.clicks.create({
      offerId: null,
      lenderId,
      userId,
      kind: 'funding_application',
    }));

    return {
      url: this.buildReferralUrl(lender.referralLinkPattern, application, lenderId, userId),
      applicationId: application.id,
      status: application.status,
      approvalNote: 'Approval is the lender\'s decision.',
    };
  }

  // ---------- admin catalog ----------

  async listLenders() {
    return this.lenders.find({ order: { active: 'DESC', name: 'ASC' } });
  }

  async createLender(dto: LenderAdminDto) {
    const lender = this.lenders.create({
      ...dto,
      active: dto.active === true,
      referralLinkPattern: dto.referralLinkPattern || null,
      repContact: dto.repContact || null,
      vettingNotes: dto.vettingNotes || null,
    });
    return this.lenders.save(lender);
  }

  async updateLender(id: string, dto: UpdateLenderAdminDto) {
    const lender = await this.lenders.findOne({ where: { id } });
    if (!lender) throw new NotFoundException('Lender not found');
    Object.assign(lender, {
      ...dto,
      referralLinkPattern: dto.referralLinkPattern === undefined ? lender.referralLinkPattern : dto.referralLinkPattern || null,
      repContact: dto.repContact === undefined ? lender.repContact : dto.repContact || null,
      vettingNotes: dto.vettingNotes === undefined ? lender.vettingNotes : dto.vettingNotes || null,
      active: dto.active === undefined ? lender.active : dto.active,
    });
    return this.lenders.save(lender);
  }

  async deleteLender(id: string) {
    const lender = await this.lenders.findOne({ where: { id } });
    if (!lender) throw new NotFoundException('Lender not found');
    lender.active = false;
    return this.lenders.save(lender);
  }

  async searchUsers(query?: string) {
    const q = (query || '').trim();
    const users = await this.users.find({
      where: q
        ? [{ email: ILike(`%${q}%`) }, { firstName: ILike(`%${q}%`) }, { lastName: ILike(`%${q}%`) }]
        : {},
      order: { createdAt: 'DESC' },
      take: 25,
    });
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      role: u.role,
      vipTier: u.vipTier || null,
      createdAt: u.createdAt,
    }));
  }

  async setVip(userId: string, vip: boolean) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    user.vipTier = vip ? 'vip' : null;
    await this.users.save(user);
    return { id: user.id, email: user.email, vipTier: user.vipTier };
  }

  async listApplications() {
    const apps = await this.applications.find({ order: { updatedAt: 'DESC' }, take: 200 });
    const userIds = [...new Set(apps.map((a) => a.userId))];
    const lenderIds = [...new Set(apps.map((a) => a.lenderId))];
    const [users, lenders] = await Promise.all([
      userIds.length ? this.users.find({ where: { id: In(userIds) } }) : [],
      lenderIds.length ? this.lenders.find({ where: { id: In(lenderIds) } }) : [],
    ]);
    const userById = new Map<string, User>(users.map((u) => [u.id, u] as const));
    const lenderById = new Map<string, FundingLender>(lenders.map((l) => [l.id, l] as const));
    return apps.map((app) => ({
      ...app,
      userEmail: userById.get(app.userId)?.email || null,
      userName: [userById.get(app.userId)?.firstName, userById.get(app.userId)?.lastName].filter(Boolean).join(' ') || null,
      lenderName: lenderById.get(app.lenderId)?.name || null,
    }));
  }

  async updateApplication(id: string, status: FundingApplicationStatus, adminNotes?: string) {
    const app = await this.applications.findOne({ where: { id } });
    if (!app) throw new NotFoundException('Funding application not found');
    app.status = status;
    if (adminNotes !== undefined) app.adminNotes = adminNotes || null;
    const now = new Date();
    if (status === FundingApplicationStatus.APPLIED) app.appliedAt = app.appliedAt || now;
    if (status === FundingApplicationStatus.APPROVED) app.approvedAt = app.approvedAt || now;
    if (status === FundingApplicationStatus.FUNDED) app.fundedAt = app.fundedAt || now;
    if (status === FundingApplicationStatus.DECLINED) app.declinedAt = app.declinedAt || now;
    return this.applications.save(app);
  }
}
