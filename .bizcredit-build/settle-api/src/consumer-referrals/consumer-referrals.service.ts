import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { ConsumerReferralCode } from './entities/consumer-referral-code.entity';
import {
  ConsumerReferral,
  ConsumerReferralStatus,
} from './entities/consumer-referral.entity';

@Injectable()
export class ConsumerReferralsService {
  private readonly logger = new Logger(ConsumerReferralsService.name);

  constructor(
    @InjectRepository(ConsumerReferralCode)
    private readonly codesRepo: Repository<ConsumerReferralCode>,
    @InjectRepository(ConsumerReferral)
    private readonly referralsRepo: Repository<ConsumerReferral>,
  ) {}

  private normalizeCode(code: string): string {
    return (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  }

  private newCode(): string {
    // Short, copyable, URL-safe. Collision retries below keep it globally unique.
    return randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  }

  /** Idempotent + race-safe: returns the existing row or mints a new unique code. */
  async ensureCode(userId: string): Promise<ConsumerReferralCode> {
    const existing = await this.codesRepo.findOne({ where: { userId } });
    if (existing) return existing;

    for (let tries = 0; tries < 8; tries += 1) {
      const referralCode = this.newCode();
      // eslint-disable-next-line no-await-in-loop
      const clash = await this.codesRepo.findOne({ where: { referralCode } });
      if (clash) continue;
      try {
        // eslint-disable-next-line no-await-in-loop
        return await this.codesRepo.save(
          this.codesRepo.create({ userId, referralCode }),
        );
      } catch (err) {
        // Concurrent first visits can race the user_id unique constraint. Re-read
        // below and use the winner rather than surfacing a transient failure.
        this.logger.warn(`consumer referral code create retry for ${userId}: ${err}`);
      }
    }

    const winner = await this.codesRepo.findOne({ where: { userId } });
    if (winner) return winner;
    throw new Error('Could not allocate a referral code');
  }

  async getMine(userId: string) {
    const codeRow = await this.ensureCode(userId);
    const rows = await this.referralsRepo.find({
      where: { referralCode: codeRow.referralCode },
    });
    const signedUpRows = rows.filter((row) =>
      row.referredUserId &&
      [ConsumerReferralStatus.SIGNED_UP, ConsumerReferralStatus.ACTIVATED].includes(row.status),
    );
    return {
      code: codeRow.referralCode,
      link: `https://settleinpeace.com/?ref=${codeRow.referralCode}`,
      stats: {
        clicks: rows.length,
        signedUp: signedUpRows.length,
        activated: rows.filter((row) => row.status === ConsumerReferralStatus.ACTIVATED).length,
      },
    };
  }

  async trackClick(codeInput: string) {
    const referralCode = this.normalizeCode(codeInput);
    const owner = await this.codesRepo.findOne({ where: { referralCode } });
    if (!owner) throw new NotFoundException('Referral code not found');
    const click = await this.referralsRepo.save(
      this.referralsRepo.create({
        referrerUserId: owner.userId,
        referralCode,
        referredUserId: null,
        status: ConsumerReferralStatus.CLICKED,
      }),
    );
    return { ok: true, clickId: click.id };
  }

  /**
   * Attach a newly registered user to a member referral. clickId links the
   * exact browser click when available; without it we still record the signup
   * so the attribution is not lost through email verification.
   */
  async attachReferredUser(codeInput: string, referredUserId: string, clickId?: string) {
    const referralCode = this.normalizeCode(codeInput);
    if (!referralCode) return { attached: false, reason: 'missing_code' };
    const owner = await this.codesRepo.findOne({ where: { referralCode } });
    if (!owner) throw new NotFoundException('Referral code not found');
    if (owner.userId === referredUserId) {
      throw new BadRequestException('You cannot refer your own account');
    }

    const existing = await this.referralsRepo.findOne({ where: { referredUserId } });
    if (existing) {
      return { attached: true, duplicate: true, status: existing.status };
    }

    let row: ConsumerReferral | null = null;
    const validClickId = clickId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clickId)
      ? clickId
      : undefined;
    if (validClickId) {
      row = await this.referralsRepo.findOne({
        where: { id: validClickId, referralCode, referredUserId: IsNull() },
      });
    }

    if (row) {
      row.referredUserId = referredUserId;
      row.status = ConsumerReferralStatus.SIGNED_UP;
      await this.referralsRepo.save(row);
    } else {
      await this.referralsRepo.save(
        this.referralsRepo.create({
          referrerUserId: owner.userId,
          referralCode,
          referredUserId,
          status: ConsumerReferralStatus.SIGNED_UP,
        }),
      );
    }
    return { attached: true, duplicate: false, status: ConsumerReferralStatus.SIGNED_UP };
  }

  /** Best-effort activation flip; must never break report import. */
  async markActivated(userId: string) {
    try {
      const row = await this.referralsRepo.findOne({
        where: { referredUserId: userId },
        order: { createdAt: 'DESC' },
      });
      if (!row || row.status === ConsumerReferralStatus.ACTIVATED) return;
      row.status = ConsumerReferralStatus.ACTIVATED;
      row.activatedAt = new Date();
      await this.referralsRepo.save(row);
    } catch (err) {
      this.logger.warn(`consumer referral activation failed for ${userId}: ${err}`);
    }
  }
}
