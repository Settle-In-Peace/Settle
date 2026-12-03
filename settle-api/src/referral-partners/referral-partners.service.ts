import {
  Injectable,
  Logger,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReferralPartner, PartnerVertical } from './entities/referral-partner.entity';
import { Referral, ReferralStatus } from './entities/referral.entity';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/L/O/0/1 confusion

function generateCode(): string {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `SIP-${out}`;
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
    },
  ) {
    const existing = await this.partnersRepo.findOne({ where: { userId } });
    if (existing) {
      throw new ConflictException('This account already has a partner profile');
    }
    if (!data.businessName || data.businessName.trim().length < 2) {
      throw new BadRequestException('Business name is required');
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
      }),
    );
    return { ...partner, referralPath: `/r/${partner.referralCode}` };
  }

  async getMyPartner(userId: string) {
    const partner = await this.partnersRepo.findOne({ where: { userId } });
    if (!partner) throw new NotFoundException('No partner profile for this account');
    return { ...partner, referralPath: `/r/${partner.referralCode}` };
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
    if (existing) return { attached: true, duplicate: true };
    await this.referralsRepo.save(
      this.referralsRepo.create({
        partnerId: partner.id,
        consumerUserId,
        consentToShare: !!opts.consentToShare,
        consumerFirstName: opts.firstName?.slice(0, 60),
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

  /**
   * Milestone hook — called by other modules (report import, letter
   * generation) when a referred consumer makes progress. Never throws:
   * attribution must never break the consumer's own workflow.
   */
  async recordMilestone(consumerUserId: string, status: ReferralStatus) {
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
