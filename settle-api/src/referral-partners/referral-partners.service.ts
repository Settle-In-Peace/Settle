import {
  Injectable,
  Logger,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { ReferralPartner, PartnerVertical } from './entities/referral-partner.entity';
import { Referral, ReferralStatus } from './entities/referral.entity';
import {
  ReferralMilestone,
  ReferralMilestoneType,
} from './entities/referral-milestone.entity';
import { SalesRep } from './entities/sales-rep.entity';
import {
  RepCommission,
  RepCommissionStatus,
  RepCommissionType,
} from './entities/rep-commission.entity';
import { User } from '../entities/user.entity';
import { ConsumerReferralCode } from '../consumer-referrals/entities/consumer-referral-code.entity';
import {
  ConsumerReferral,
  ConsumerReferralStatus,
} from '../consumer-referrals/entities/consumer-referral.entity';
import { EmailService } from '../email/email.service';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/L/O/0/1 confusion

function generateCode(): string {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `SIP-${out}`;
}

function firstNameOnly(value?: string): string | undefined {
  const first = value?.trim().split(/\s+/)[0];
  return first ? first.slice(0, 60) : undefined;
}

const STATUS_ORDER: ReferralStatus[] = [
  ReferralStatus.REGISTERED,
  ReferralStatus.DEBTS_TRACKED,
  ReferralStatus.LETTERS_SENT,
  ReferralStatus.CREDIT_READY,
];

@Injectable()
export class ReferralPartnersService {
  private readonly logger = new Logger(ReferralPartnersService.name);

  constructor(
    @InjectRepository(ReferralPartner)
    private readonly partnersRepo: Repository<ReferralPartner>,
    @InjectRepository(Referral)
    private readonly referralsRepo: Repository<Referral>,
    @InjectRepository(ReferralMilestone)
    private readonly milestonesRepo: Repository<ReferralMilestone>,
    @InjectRepository(SalesRep)
    private readonly salesRepsRepo: Repository<SalesRep>,
    @InjectRepository(RepCommission)
    private readonly commissionsRepo: Repository<RepCommission>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(ConsumerReferralCode)
    private readonly consumerCodesRepo: Repository<ConsumerReferralCode>,
    @InjectRepository(ConsumerReferral)
    private readonly consumerReferralsRepo: Repository<ConsumerReferral>,
    private readonly emailService: EmailService,
  ) {}

  async signupPartner(
    userId: string,
    data: {
      businessName: string;
      vertical: PartnerVertical;
      contactName?: string;
      website?: string;
      city?: string;
      state?: string;
      recruitingRepCode?: string;
    },
  ) {
    const existing = await this.partnersRepo.findOne({ where: { userId } });
    if (existing) {
      throw new ConflictException('This account already has a partner profile');
    }
    if (!data.businessName || data.businessName.trim().length < 2) {
      throw new BadRequestException('Business name is required');
    }

    const requestedRepCode = data.recruitingRepCode?.trim().toUpperCase();
    let recruitingRep: SalesRep | null = null;
    if (requestedRepCode) {
      recruitingRep = await this.salesRepsRepo.findOne({
        where: { repCode: requestedRepCode, active: true },
      });
      if (!recruitingRep) {
        throw new BadRequestException('Rep code not recognized');
      }
    }

    let code = generateCode();
    for (let tries = 0; tries < 5; tries += 1) {
      // eslint-disable-next-line no-await-in-loop
      const clash = await this.partnersRepo.findOne({ where: { referralCode: code } });
      if (!clash) break;
      code = generateCode();
    }
    const partner = await this.partnersRepo.save(
      this.partnersRepo.create({
        userId,
        businessName: data.businessName.trim().slice(0, 160),
        vertical: data.vertical || PartnerVertical.OTHER,
        contactName: data.contactName?.slice(0, 120),
        website: data.website?.slice(0, 200),
        city: data.city?.slice(0, 80),
        state: data.state?.slice(0, 40),
        referralCode: code,
        recruitingRepCode: recruitingRep?.repCode || null,
      }),
    );

    if (recruitingRep) {
      await this.commissionsRepo.save(
        this.commissionsRepo.create({
          repId: recruitingRep.id,
          partnerId: partner.id,
          type: RepCommissionType.SIGNUP_BOUNTY,
          amountCents: 0,
          status: RepCommissionStatus.PENDING,
          note: 'Partner signup attribution. Amount is determined only when flat-rate subscription billing is configured.',
        }),
      );
    }

    return { ...partner, referralPath: `/r/${partner.referralCode}` };
  }

  async getMyPartner(userId: string) {
    const partner = await this.partnersRepo.findOne({ where: { userId } });
    if (!partner) throw new NotFoundException('No partner profile for this account');
    return { ...partner, referralPath: `/r/${partner.referralCode}` };
  }

  async adminCreateRep(data: { email: string; repCode: string; name: string; userId?: string }) {
    const email = data.email.trim().toLowerCase();
    const repCode = data.repCode.trim().toUpperCase();
    const name = data.name.trim();
    if (!email || !repCode || !name) {
      throw new BadRequestException('Email, rep code, and name are required');
    }
    const existing = await this.salesRepsRepo.findOne({ where: { repCode } });
    if (existing) throw new ConflictException('Rep code already exists');
    return this.salesRepsRepo.save(
      this.salesRepsRepo.create({
        email,
        repCode,
        name: name.slice(0, 120),
        userId: data.userId || null,
        active: true,
      }),
    );
  }

  async adminListReps() {
    const reps = await this.salesRepsRepo.find({ order: { createdAt: 'DESC' } });
    return Promise.all(
      reps.map(async (rep) => ({
        ...rep,
        recruitedPartners: await this.partnersRepo.count({
          where: { recruitingRepCode: rep.repCode },
        }),
      })),
    );
  }

  /** Admin aggregate snapshot across partner, consumer, rep, and commission referrals. */
  async adminOverview() {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [partners, referrals, milestonesThisMonth, totalReps, activeReps, commissions, consumerCodes, consumerReferrals] =
      await Promise.all([
        this.partnersRepo.find(),
        this.referralsRepo.find(),
        this.milestonesRepo.count({ where: { createdAt: MoreThanOrEqual(monthStart) } }),
        this.salesRepsRepo.count(),
        this.salesRepsRepo.count({ where: { active: true } }),
        this.commissionsRepo.find(),
        this.consumerCodesRepo.count(),
        this.consumerReferralsRepo.find(),
      ]);

    const byVertical: Record<string, { total: number; active: number }> = {};
    for (const vertical of Object.values(PartnerVertical)) {
      byVertical[vertical] = { total: 0, active: 0 };
    }
    for (const partner of partners) {
      const key = partner.vertical || PartnerVertical.OTHER;
      if (!byVertical[key]) byVertical[key] = { total: 0, active: 0 };
      byVertical[key].total += 1;
      if (partner.status === 'active') byVertical[key].active += 1;
    }

    const emptyMoneyBucket = () => ({ count: 0, cents: 0 });
    const commissionsByStatus: Record<string, { count: number; cents: number }> = {};
    for (const status of Object.values(RepCommissionStatus)) commissionsByStatus[status] = emptyMoneyBucket();
    const commissionsByType: Record<
      string,
      { count: number; cents: number; pendingCents: number; approvedCents: number; paidCents: number }
    > = {};
    for (const type of Object.values(RepCommissionType)) {
      commissionsByType[type] = {
        count: 0,
        cents: 0,
        pendingCents: 0,
        approvedCents: 0,
        paidCents: 0,
      };
    }

    for (const commission of commissions) {
      const cents = Number(commission.amountCents || 0);
      if (!commissionsByStatus[commission.status]) commissionsByStatus[commission.status] = emptyMoneyBucket();
      commissionsByStatus[commission.status].count += 1;
      commissionsByStatus[commission.status].cents += cents;

      if (!commissionsByType[commission.type]) {
        commissionsByType[commission.type] = {
          count: 0,
          cents: 0,
          pendingCents: 0,
          approvedCents: 0,
          paidCents: 0,
        };
      }
      commissionsByType[commission.type].count += 1;
      commissionsByType[commission.type].cents += cents;
      if (commission.status === RepCommissionStatus.PENDING) commissionsByType[commission.type].pendingCents += cents;
      if (commission.status === RepCommissionStatus.APPROVED) commissionsByType[commission.type].approvedCents += cents;
      if (commission.status === RepCommissionStatus.PAID) commissionsByType[commission.type].paidCents += cents;
    }

    const signups = consumerReferrals.filter(
      (row) =>
        row.referredUserId ||
        row.status === ConsumerReferralStatus.SIGNED_UP ||
        row.status === ConsumerReferralStatus.ACTIVATED,
    ).length;
    const activations = consumerReferrals.filter(
      (row) => row.status === ConsumerReferralStatus.ACTIVATED || !!row.activatedAt,
    ).length;

    return {
      generatedAt: new Date().toISOString(),
      partners: {
        total: partners.length,
        active: partners.filter((partner) => partner.status === 'active').length,
        byVertical,
      },
      referrals: {
        total: referrals.length,
        sharingProgress: referrals.filter((referral) => referral.consentToShare).length,
      },
      milestones: {
        thisMonth: milestonesThisMonth,
      },
      salesReps: {
        total: totalReps,
        active: activeReps,
      },
      commissions: {
        totalCount: commissions.length,
        totalCents: commissions.reduce((sum, row) => sum + Number(row.amountCents || 0), 0),
        byStatus: commissionsByStatus,
        byType: commissionsByType,
      },
      consumerReferrals: {
        codesIssued: consumerCodes,
        clicks: consumerReferrals.length,
        signups,
        activations,
      },
    };
  }

  /** Admin list of every partner with aggregate referral counts. */
  async adminListPartners() {
    const [partners, referrals] = await Promise.all([
      this.partnersRepo.find({ order: { createdAt: 'DESC' } }),
      this.referralsRepo.find(),
    ]);
    const counts = new Map<string, { total: number; shared: number }>();
    for (const referral of referrals) {
      const current = counts.get(referral.partnerId) || { total: 0, shared: 0 };
      current.total += 1;
      if (referral.consentToShare) current.shared += 1;
      counts.set(referral.partnerId, current);
    }
    return partners.map((partner) => ({
      id: partner.id,
      businessName: partner.businessName,
      vertical: partner.vertical,
      referralCode: partner.referralCode,
      status: partner.status,
      city: partner.city || null,
      state: partner.state || null,
      contactName: partner.contactName || null,
      recruitingRepCode: partner.recruitingRepCode || null,
      createdAt: partner.createdAt,
      referralCount: counts.get(partner.id)?.total || 0,
      sharedReferralCount: counts.get(partner.id)?.shared || 0,
    }));
  }

  /** Admin commission ledger with rep and partner display context joined in. */
  async adminListCommissions() {
    const [commissions, reps, partners] = await Promise.all([
      this.commissionsRepo.find({ order: { createdAt: 'DESC' } }),
      this.salesRepsRepo.find(),
      this.partnersRepo.find(),
    ]);
    const repById = new Map(reps.map((rep) => [rep.id, rep]));
    const partnerById = new Map(partners.map((partner) => [partner.id, partner]));
    return commissions.map((commission) => {
      const rep = repById.get(commission.repId);
      const partner = partnerById.get(commission.partnerId);
      return {
        ...commission,
        repCode: rep?.repCode || null,
        repName: rep?.name || null,
        partnerBusinessName: partner?.businessName || null,
      };
    });
  }

  /**
   * Rep self-service attribution view. Access is keyed by the authenticated
   * user's email matching a sales_reps row, so reps do not need admin role.
   */
  async getRepSelfService(email?: string) {
    const normalized = email?.trim().toLowerCase();
    if (!normalized) throw new NotFoundException('No sales rep profile for this account');
    const rep = await this.salesRepsRepo.findOne({
      where: { email: normalized, active: true },
    });
    if (!rep) throw new NotFoundException('No sales rep profile for this account');

    const [partners, commissions] = await Promise.all([
      this.partnersRepo.find({
        where: { recruitingRepCode: rep.repCode },
        order: { createdAt: 'DESC' },
      }),
      this.commissionsRepo.find({
        where: { repId: rep.id },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const centsByStatus = (status: RepCommissionStatus) =>
      commissions
        .filter((entry) => entry.status === status)
        .reduce((sum, entry) => sum + entry.amountCents, 0);

    return {
      rep: {
        id: rep.id,
        name: rep.name,
        repCode: rep.repCode,
        active: rep.active,
      },
      partners: partners.map((partner) => ({
        id: partner.id,
        businessName: partner.businessName,
        vertical: partner.vertical,
        city: partner.city,
        state: partner.state,
        status: partner.status,
        createdAt: partner.createdAt,
      })),
      commissions,
      totals: {
        partners: partners.length,
        pendingCents: centsByStatus(RepCommissionStatus.PENDING),
        approvedCents: centsByStatus(RepCommissionStatus.APPROVED),
        paidCents: centsByStatus(RepCommissionStatus.PAID),
      },
    };
  }

  /** Public landing-page validation — business name + vertical only. */
  async trackCode(code: string) {
    const partner = await this.partnersRepo.findOne({
      where: { referralCode: code.toUpperCase().trim() },
    });
    if (!partner || partner.status !== 'active') {
      throw new NotFoundException('Referral code not found');
    }
    return { businessName: partner.businessName, vertical: partner.vertical };
  }

  /**
   * Link a freshly registered consumer to the partner whose link they
   * followed. Idempotent — repeat attaches return the existing record.
   */
  async attachConsumer(
    code: string,
    consumerUserId: string,
    opts: { firstName?: string; consentToShare: boolean },
  ) {
    const partner = await this.partnersRepo.findOne({
      where: { referralCode: code.toUpperCase().trim() },
    });
    if (!partner || partner.status !== 'active') {
      throw new NotFoundException('Referral code not found');
    }
    const existing = await this.referralsRepo.findOne({
      where: { partnerId: partner.id, consumerUserId },
    });
    if (existing) {
      // A repeat visit must not silently revoke sharing just because the form
      // checkbox starts unchecked. But an explicit checked box can upgrade a
      // prior private linkage into consent; settings remains the revocation UI.
      let changed = false;
      if (opts.consentToShare && !existing.consentToShare) {
        changed = true;
        const now = new Date();
        existing.consentToShare = true;
        existing.consentGrantedAt = now;
        existing.consentUpdatedAt = now;
        existing.consentRevokedAt = null;
      }
      if (opts.firstName && !existing.consumerFirstName) {
        changed = true;
        existing.consumerFirstName = firstNameOnly(opts.firstName);
      }
      if (changed) await this.referralsRepo.save(existing);
      return { attached: true, duplicate: true, consentToShare: existing.consentToShare };
    }
    await this.referralsRepo.save(
      this.referralsRepo.create({
        partnerId: partner.id,
        consumerUserId,
        consentToShare: !!opts.consentToShare,
        consentGrantedAt: opts.consentToShare ? new Date() : null,
        consentUpdatedAt: new Date(),
        consumerFirstName: firstNameOnly(opts.firstName),
        status: ReferralStatus.REGISTERED,
        milestones: [{ status: ReferralStatus.REGISTERED, at: new Date().toISOString() }],
      }),
    );
    return { attached: true, duplicate: false };
  }

  /**
   * Partner dashboard. Privacy rule: consumers who did not consent appear
   * only inside the anonymous aggregate — never as rows.
   */
  async dashboard(userId: string) {
    const partner = await this.getMyPartner(userId);
    const referrals = await this.referralsRepo.find({
      where: { partnerId: partner.id },
      order: { createdAt: 'DESC' },
    });
    const consented = referrals.filter((r) => r.consentToShare);
    const rows = consented.map((r) => ({
      firstName: r.consumerFirstName || 'there',
      status: r.status,
      milestones: r.milestones || [],
      since: r.createdAt,
    }));
    const creditReady = referrals.filter((r) => r.status === ReferralStatus.CREDIT_READY).length;
    return {
      partner: {
        businessName: partner.businessName,
        vertical: partner.vertical,
        referralCode: partner.referralCode,
        referralPath: `/r/${partner.referralCode}`,
      },
      totals: {
        referrals: referrals.length,
        anonymous: referrals.length - consented.length,
        creditReady,
      },
      referrals: rows,
    };
  }


  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private milestoneLabel(type: ReferralMilestoneType): string {
    switch (type) {
      case ReferralMilestoneType.REPORT_IMPORTED:
        return 'report imported';
      case ReferralMilestoneType.MONITORING_ENROLLED:
        return 'credit monitoring activated';
      case ReferralMilestoneType.DISPUTE_ROUND_SENT:
        return 'dispute round marked sent';
      case ReferralMilestoneType.DISPUTE_ROUND_COMPLETED:
        return 'dispute round completed';
      case ReferralMilestoneType.ITEMS_DELETED:
        return 'dispute item status updated';
      default:
        return 'progress milestone completed';
    }
  }

  /**
   * Transactional partner milestone alert. Strictly consent-gated and rolling-
   * 24h throttled per partner. Best-effort by design: email must never break a
   * consumer workflow or leak anonymous referrals.
   */
  private async maybeSendMilestoneEmail(referral: Referral, type: ReferralMilestoneType) {
    try {
      if (!referral.consentToShare || referral.consentRevokedAt) return;
      const partner = await this.partnersRepo.findOne({ where: { id: referral.partnerId } });
      if (!partner || partner.status !== 'active') return;

      const now = new Date();
      const lastSent = partner.lastMilestoneEmailAt ? new Date(partner.lastMilestoneEmailAt) : null;
      if (lastSent && now.getTime() - lastSent.getTime() < 24 * 60 * 60 * 1000) return;

      const account = await this.usersRepo.findOne({ where: { id: partner.userId } });
      if (!account?.email) return;

      const frontendUrl = (process.env.FRONTEND_URL || 'https://settleinpeace.com').replace(/\/+$/, '');
      const dashboardUrl = `${frontendUrl}/partners/dashboard`;
      const mailingAddress =
        process.env.MAILING_ADDRESS || 'Settle In Peace, Inc., 172 W Verdugo Ave, Burbank, CA 91502';
      const milestone = this.escapeHtml(this.milestoneLabel(type));
      const businessName = this.escapeHtml(partner.businessName);
      const html = `<div style="font-family:Arial,sans-serif;max-width:640px;line-height:1.6;color:#18181b;">
        <h2 style="margin:0 0 14px;color:#18181b;">A referred customer completed a milestone</h2>
        <p>Hello ${businessName},</p>
        <p>A customer you referred to Settle In Peace — someone who chose to share progress milestones with you — completed a milestone: <strong>${milestone}</strong>.</p>
        <p><a href="${dashboardUrl}" style="color:#2563eb;">Log in to your partner dashboard</a> to view the consent-shared progress.</p>
        <p style="font-size:13px;color:#52525b;">This is a transactional account notification. It is not a promise or representation of any credit-score increase, item deletion, loan approval, or other outcome.</p>
        <hr style="border:none;border-top:1px solid #e4e4e7;margin:24px 0;" />
        <p style="font-size:12px;color:#71717a;">Settle In Peace<br />${this.escapeHtml(mailingAddress)}</p>
      </div>`;

      const sent = await this.emailService.sendEmail(
        account.email,
        'A referred customer completed a milestone — Settle In Peace',
        html,
      );
      if (sent) {
        await this.partnersRepo.update(partner.id, { lastMilestoneEmailAt: now });
      }
    } catch (err) {
      this.logger.warn(`milestone email failed for partner ${referral.partnerId}: ${err}`);
    }
  }

  private sanitizeMilestoneMetadata(input?: Record<string, unknown>): Record<string, number> {
    const out: Record<string, number> = {};
    const roundNumber = Number(input?.roundNumber);
    if (Number.isInteger(roundNumber) && roundNumber > 0 && roundNumber < 100) {
      out.roundNumber = roundNumber;
    }
    const totalDeleted = Number(input?.totalDeleted);
    if (Number.isInteger(totalDeleted) && totalDeleted >= 0 && totalDeleted < 10000) {
      out.totalDeleted = totalDeleted;
    }
    return out;
  }

  private async advanceLegacyStatus(referral: Referral, status: ReferralStatus) {
    if (STATUS_ORDER.indexOf(status) <= STATUS_ORDER.indexOf(referral.status)) return;
    referral.status = status;
    referral.milestones = [
      ...(referral.milestones || []),
      { status, at: new Date().toISOString() },
    ];
    await this.referralsRepo.save(referral);
  }

  /**
   * Record a coarse progress event for every partner attribution on this
   * consumer. This is write-only pipeline state; partner reads still filter on
   * current consent, so a consumer who never opts in is never exposed as a row.
   * Metadata is aggressively whitelisted to round/count integers only.
   */
  async recordProgressEvent(
    consumerUserId: string,
    type: ReferralMilestoneType,
    metadataInput?: Record<string, unknown>,
  ) {
    try {
      const metadata = this.sanitizeMilestoneMetadata(metadataInput);
      const referrals = await this.referralsRepo.find({ where: { consumerUserId } });
      for (const referral of referrals) {
        const prior = await this.milestonesRepo.find({
          where: { referralId: referral.id, type },
          order: { createdAt: 'DESC' },
        });

        if (
          (type === ReferralMilestoneType.REPORT_IMPORTED ||
            type === ReferralMilestoneType.MONITORING_ENROLLED) &&
          prior.length > 0
        ) {
          continue;
        }
        if (
          (type === ReferralMilestoneType.DISPUTE_ROUND_SENT ||
            type === ReferralMilestoneType.DISPUTE_ROUND_COMPLETED) &&
          metadata.roundNumber &&
          prior.some((m) => m.metadata?.roundNumber === metadata.roundNumber)
        ) {
          continue;
        }
        if (type === ReferralMilestoneType.ITEMS_DELETED) {
          const maxPrior = prior.reduce(
            (max, m) => Math.max(max, Number(m.metadata?.totalDeleted || 0)),
            0,
          );
          if ((metadata.totalDeleted || 0) <= maxPrior) continue;
        }

        await this.milestonesRepo.save(
          this.milestonesRepo.create({
            userId: consumerUserId,
            partnerId: referral.partnerId,
            referralId: referral.id,
            type,
            metadata,
          }),
        );

        await this.maybeSendMilestoneEmail(referral, type);

        if (type === ReferralMilestoneType.REPORT_IMPORTED) {
          await this.advanceLegacyStatus(referral, ReferralStatus.DEBTS_TRACKED);
        }
        if (
          type === ReferralMilestoneType.DISPUTE_ROUND_SENT ||
          type === ReferralMilestoneType.DISPUTE_ROUND_COMPLETED
        ) {
          await this.advanceLegacyStatus(referral, ReferralStatus.LETTERS_SENT);
        }
        if (type === ReferralMilestoneType.ITEMS_DELETED) {
          await this.advanceLegacyStatus(referral, ReferralStatus.CREDIT_READY);
        }
      }
    } catch (err) {
      this.logger.warn(`recordProgressEvent failed for ${consumerUserId}: ${err}`);
    }
  }

  /** Consumer settings: every partner attribution and its current consent state. */
  async listConsumerSharing(consumerUserId: string) {
    const referrals = await this.referralsRepo.find({
      where: { consumerUserId },
      order: { createdAt: 'DESC' },
    });
    const partners = await Promise.all(
      referrals.map((r) => this.partnersRepo.findOne({ where: { id: r.partnerId } })),
    );
    return referrals.map((referral, index) => ({
      referralId: referral.id,
      partnerId: referral.partnerId,
      businessName: partners[index]?.businessName || 'Referring partner',
      vertical: partners[index]?.vertical || 'other',
      consentToShare: referral.consentToShare,
      consentGrantedAt: referral.consentGrantedAt,
      consentRevokedAt: referral.consentRevokedAt,
      consentUpdatedAt: referral.consentUpdatedAt,
    }));
  }

  /** Consumer-controlled consent switch. Revoking is immediate and lossless. */
  async setConsumerSharing(consumerUserId: string, referralId: string, consentToShare: boolean) {
    const referral = await this.referralsRepo.findOne({
      where: { id: referralId, consumerUserId },
    });
    if (!referral) throw new NotFoundException('Referral sharing preference not found');
    if (referral.consentToShare !== consentToShare) {
      const now = new Date();
      referral.consentToShare = consentToShare;
      referral.consentUpdatedAt = now;
      if (consentToShare) {
        referral.consentGrantedAt = now;
        referral.consentRevokedAt = null;
      } else {
        referral.consentRevokedAt = now;
      }
      await this.referralsRepo.save(referral);
    }
    return {
      referralId: referral.id,
      consentToShare: referral.consentToShare,
      consentGrantedAt: referral.consentGrantedAt,
      consentRevokedAt: referral.consentRevokedAt,
      consentUpdatedAt: referral.consentUpdatedAt,
    };
  }

  private async consentedReferralRows(partnerId: string) {
    const referrals = await this.referralsRepo.find({
      where: { partnerId, consentToShare: true },
      order: { createdAt: 'DESC' },
    });
    const milestones = referrals.length
      ? await this.milestonesRepo.find({
          where: { partnerId },
          order: { createdAt: 'ASC' },
        })
      : [];
    return referrals.map((referral) => ({
      referralId: referral.id,
      displayName: referral.consumerFirstName || 'Referred customer',
      since: referral.createdAt,
      milestones: milestones
        .filter((m) => m.referralId === referral.id)
        .map((m) => ({
          type: m.type,
          metadata: m.metadata || {},
          at: m.createdAt,
        })),
    }));
  }

  /** Boomerang pipeline rows — consented consumers only, milestone statuses only. */
  async listPartnerReferrals(userId: string) {
    const partner = await this.getMyPartner(userId);
    return {
      partner: {
        businessName: partner.businessName,
        vertical: partner.vertical,
        referralCode: partner.referralCode,
        referralPath: `/r/${partner.referralCode}`,
      },
      referrals: await this.consentedReferralRows(partner.id),
    };
  }

  /** Recent re-engage events. `days` is bounded to keep this an alert feed. */
  async partnerAlerts(userId: string, days = 30) {
    const partner = await this.getMyPartner(userId);
    const boundedDays = Math.min(Math.max(Number(days) || 30, 1), 180);
    const cutoff = new Date(Date.now() - boundedDays * 24 * 60 * 60 * 1000);
    const rows = await this.consentedReferralRows(partner.id);
    const alerts = rows.flatMap((row) =>
      row.milestones
        .filter((m) => new Date(m.at) >= cutoff)
        .map((m) => ({
          referralId: row.referralId,
          displayName: row.displayName,
          type: m.type,
          metadata: m.metadata,
          at: m.at,
          action: 'Re-engage now',
        })),
    );
    alerts.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return { days: boundedDays, alerts };
  }

  async partnerStats(userId: string) {
    const partner = await this.getMyPartner(userId);
    const referrals = await this.referralsRepo.find({ where: { partnerId: partner.id } });
    const consented = referrals.filter((r) => r.consentToShare);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthMilestones = await this.milestonesRepo.find({ where: { partnerId: partner.id } });
    const activeCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const activeReferralIds = new Set(
      monthMilestones
        .filter((m) => m.createdAt >= activeCutoff)
        .map((m) => m.referralId),
    );
    return {
      totalReferrals: referrals.length,
      sharingProgress: consented.length,
      anonymous: referrals.length - consented.length,
      active: activeReferralIds.size,
      milestonesThisMonth: monthMilestones.filter((m) => m.createdAt >= monthStart).length,
      reengageAlerts30d: (await this.partnerAlerts(userId, 30)).alerts.length,
    };
  }

  /**
   * Milestone hook — called by other modules (report import, letter
   * generation) when a referred consumer makes progress. Never throws:
   * attribution must never break the consumer's own workflow.
   */
  async recordMilestone(consumerUserId: string, status: ReferralStatus) {
    if (status === ReferralStatus.DEBTS_TRACKED) {
      void this.recordProgressEvent(consumerUserId, ReferralMilestoneType.REPORT_IMPORTED);
    }
    try {
      const referrals = await this.referralsRepo.find({ where: { consumerUserId } });
      for (const r of referrals) {
        if (STATUS_ORDER.indexOf(status) <= STATUS_ORDER.indexOf(r.status)) continue;
        r.status = status;
        r.milestones = [
          ...(r.milestones || []),
          { status, at: new Date().toISOString() },
        ];
        // eslint-disable-next-line no-await-in-loop
        await this.referralsRepo.save(r);
      }
    } catch (err) {
      this.logger.warn(`recordMilestone failed for ${consumerUserId}: ${err}`);
    }
  }
}
